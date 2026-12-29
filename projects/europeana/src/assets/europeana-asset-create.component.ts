import { Component, EventEmitter, Input, OnChanges, Output, inject, signal, ViewChild } from '@angular/core';
import { JsonValue } from '@angular-devkit/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';
import { AlertComponent, DataAddressFormComponent, JsonObjectInputComponent, } from '@eclipse-edc/dashboard-core';
import { NanoJsonEditorComponent } from '../shared/nano-json-editor.component';
import {
  Asset as DspAsset,
  AssetDistribution,
  AssetInput as DspAssetInput,
  DataAddress,
  EdcConnectorClientError,
  IdResponse,
} from '@europeana/dsp-connector-client';
import { dcatFormFields, dcatOwnedKeys, EuropeanaDcatResourcePropertiesComponent } from '../dcat';
import { optionalLocalValue } from '../jsonld/optional-local-value';
import { EuropeanaAssetService } from './europeana-asset.service';

@Component({
  selector: 'europeana-asset-create',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    AlertComponent,
    NgClass,
    JsonObjectInputComponent,
    NanoJsonEditorComponent,
    DataAddressFormComponent,
    EuropeanaDcatResourcePropertiesComponent,
  ],
  templateUrl: './europeana-asset-create.component.html',
  styleUrl: '../../../dashboard-core/assets/src/asset-create/asset-create.component.css',
})
export class EuropeanaAssetCreateComponent implements OnChanges {
  private readonly europeanaAssetService = inject(EuropeanaAssetService);
  private readonly formBuilder = inject(FormBuilder);

  @Input() asset?: DspAsset;
  @Output() created = new EventEmitter<IdResponse>();
  @Output() updated = new EventEmitter<void>();

  @ViewChild(NanoJsonEditorComponent) distributionsEditor?: NanoJsonEditorComponent;

  /** Keys for Resource common fields — resolved from DCAT_FORM_FIELDS catalog in the template. */
  readonly resourceFieldKeys = ['title', 'description', 'publisher'] as const;

  mode: 'create' | 'update' = 'create';
  errorMsg = '';

  readonly propertiesExcludeKeys: string[] = [
    '@context',
    'id',
    'name',
    'contenttype',
    'distribution',
    'issued',
    'modified',
    ...dcatOwnedKeys(dcatFormFields(...this.resourceFieldKeys)),
  ];

  readonly privateExcludeKeys = ['@context'];

  /** Bound ONCE as @Input() to child editors — never mutated by child change events (prevents CD loops). */
  initialProperties: Record<string, JsonValue> = {};
  initialPrivateProperties: Record<string, JsonValue> = {};
  dataAddress?: DataAddress;
  readonly distributions = signal<AssetDistribution[]>([]);

  /** Latest snapshots emitted by child editors — merged only on submit. */
  private latestResourceProperties: Record<string, JsonValue> = {};
  private latestJsonObjectProperties: Record<string, JsonValue> = {};
  private latestPrivateProperties: Record<string, JsonValue> = {};
  private latestFormDataAddress?: DataAddress;

  assetForm: FormGroup = this.formBuilder.group({
    id: [''],
    name: [''],
    contenttype: [''],
    issued: [''],
    modified: [''],
  });

  async ngOnChanges(): Promise<void> {
    if (this.asset) {
      this.mode = 'update';
      await this.updateAssetAndSyncForm();
    }
  }

  get formTitle(): string {
    if (!this.asset) {
      return 'Asset';
    }
    return (
      this.readTitleProp('name') ??
      this.readTitleProp('title') ??
      this.asset['@id'] ??
      this.asset.id ??
      'Asset'
    );
  }

  onResourcePropertiesChange(updated: Record<string, JsonValue>): void {
    this.latestResourceProperties = updated ?? {};
  }

  onJsonObjectPropertiesChange(updated: Record<string, JsonValue>): void {
    this.latestJsonObjectProperties = updated ?? {};
  }

  onPrivatePropertiesChange(updated: Record<string, JsonValue>): void {
    this.latestPrivateProperties = updated ?? {};
  }

  onDataAddressChange(address: DataAddress): void {
    this.latestFormDataAddress = address;
  }

  createAsset(): void {
    if (!this.assetForm.valid) {
      console.error('Create asset called with invalid form');
      return;
    }

    const assetInput = this.createAssetInput();

    if (this.mode === 'create') {
      this.europeanaAssetService
        .createAsset(assetInput)
        .then((idResponse: IdResponse) => this.created.emit(idResponse))
        .catch((err: EdcConnectorClientError | Error) => (this.errorMsg = err.message));
    } else if (this.mode === 'update') {
      this.europeanaAssetService
        .updateAsset(assetInput)
        .then(() => this.updated.emit())
        .catch((err: EdcConnectorClientError | Error) => (this.errorMsg = err.message));
    }
  }

  summarizeDistribution = (dist: Record<string, any>, index: number): string => {
    const id = dist?.['@id'] || dist?.['id'];
    const props = dist?.['properties'] as Record<string, any> | undefined;
    const title = props?.['title'] || props?.['mediaType'] || props?.['format'];

    if (id && title && id !== title) {
      return `${id} — ${title}`;
    }
    return String(id || title || `#${index + 1}`);
  };

  private async updateAssetAndSyncForm(): Promise<void> {
    const assetId = this.asset?.id ?? this.asset?.['@id'];
    const compactedProps = await this.europeanaAssetService.compactForForm(this.asset!.properties);
    const compactedPrivate = await this.europeanaAssetService.compactForForm(this.asset!.privateProperties);
    const compactedAddress = this.asset!.dataAddress
      ? await this.europeanaAssetService.compactNode<DataAddress>(this.asset!.dataAddress)
      : undefined;

    // Set initial inputs ONCE
    this.initialProperties = compactedProps;
    this.initialPrivateProperties = compactedPrivate;
    this.dataAddress = compactedAddress;

    // Seed latest state so submitting without editing preserves all loaded values
    this.latestResourceProperties = { ...compactedProps };
    this.latestJsonObjectProperties = { ...compactedProps };
    this.latestPrivateProperties = { ...compactedPrivate };
    this.latestFormDataAddress = compactedAddress;

    // Load pre-existing distributions from inline asset OR raw GET /v3/assets/{id}
    let rawDistributions =
      this.extractRawDistributions(this.asset) ?? this.extractRawDistributions(this.asset?.properties);
    const hasInline = Array.isArray(rawDistributions) ? rawDistributions.length > 0 : !!rawDistributions;
    if (!hasInline && assetId) {
      try {
        const dspAsset = await this.europeanaAssetService.getDspAsset(assetId);
        rawDistributions =
          this.extractRawDistributions(dspAsset) ?? this.extractRawDistributions(dspAsset.properties);
      } catch (err) {
        console.error('Failed to fetch DSP asset for distributions:', err);
        rawDistributions = undefined;
      }
    }

    const distArray = Array.isArray(rawDistributions)
      ? rawDistributions
      : rawDistributions
        ? [rawDistributions]
        : [];

    this.distributions.set( await Promise.all(
      distArray.map(async dist => {
        const record = dist as Record<string, unknown>;
        const distProps = record['properties']
          ? await this.europeanaAssetService.compactForForm(record['properties'])
          : {};
        const distAddr = record['dataAddress']
          ? await this.europeanaAssetService.compactNode<DataAddress>(record['dataAddress'])
          : undefined;
        const rootIssued = this.readDateField(record, {}, 'issued');

        return this.normalizeDistribution(
          {
            '@id': (record['@id'] as string) ?? (record['id'] as string) ?? '',
            properties: distProps,
            ...(rootIssued ? { issued: rootIssued } : {}),
            ...(distAddr ? { dataAddress: distAddr } : {}),
          },
          record,
        );
      }),
    ));

    const assetRecord = this.asset as unknown as Record<string, unknown>;
    this.assetForm.patchValue({
      id: assetId ?? '',
      name: compactedProps['name'] ?? '',
      contenttype: compactedProps['contenttype'] ?? '',
      issued: this.readDateField(assetRecord, compactedProps, 'issued') ?? '',
      modified: this.readDateField(assetRecord, compactedProps, 'modified') ?? '',
    });
  }

  private extractRawDistributions(source: unknown): unknown {
    if (!source || typeof source !== 'object') {
      return undefined;
    }
    const obj = source as Record<string, unknown>;
    const edcKey       = 'https://w3id.org/edc/v0.0.1/ns/distribution';
    const dcatSlashKey = 'https://www.w3.org/ns/dcat/distribution';
    const dcatHashKey  = 'http://www.w3.org/ns/dcat#distribution';

    return (
      obj['distribution'] ??
      obj['dcat:distribution'] ??
      obj[edcKey] ??
      obj[dcatSlashKey] ??
      obj[dcatHashKey]
    );
  }

  private createAssetInput(): DspAssetInput {
    const owned = new Set(this.propertiesExcludeKeys.map(k => k.toLowerCase()));
    const preservedOwned = Object.fromEntries(
      Object.entries(this.latestResourceProperties).filter(([k]) => owned.has(k.toLowerCase())),
    );

    const address = this.withDataAddressType(this.latestFormDataAddress ?? this.dataAddress);

    const asset: DspAssetInput = {
      '@type': 'Asset',
      ...(address ? { dataAddress: address } : {}),
      properties: {
        ...preservedOwned,
        ...this.latestJsonObjectProperties,
      },
      privateProperties: { ...this.latestPrivateProperties },
    };

    const id = this.assetForm.value.id || this.asset?.['@id'] || this.asset?.id;
    if (id) {
      asset['@id'] = id;
    }

    const issued = this.assetForm.value.issued?.trim();
    if (issued) {
      (asset as unknown as Record<string, unknown>)['issued'] = issued;
    }

    const modified = this.assetForm.value.modified?.trim();
    if (modified) {
      (asset as unknown as Record<string, unknown>)['modified'] = modified;
    }

    if (this.assetForm.value.name) {
      asset.properties['name'] = this.assetForm.value.name;
    }

    if (this.assetForm.value.contenttype) {
      asset.properties['contenttype'] = this.assetForm.value.contenttype;
    }

    const latestDistributions: AssetDistribution[] =
      this.distributionsEditor?.getLatestValue() ?? this.distributions();

    if (latestDistributions.length > 0 || this.mode === 'update') {
      asset.distribution = latestDistributions.map(dist =>
        this.normalizeDistribution(dist, dist as unknown as Record<string, unknown>),
      );
    }

    return asset;
  }

  private normalizeDistribution(
    dist: Partial<AssetDistribution>,
    rawRecord?: Record<string, unknown>,
  ): AssetDistribution {
    const props: Record<string, JsonValue> = { ...((dist.properties ?? {}) as Record<string, JsonValue>) };

    const rootModified = rawRecord ? this.readDateField(rawRecord, {}, 'modified') : '';
    if (rootModified && !props['modified']) {
      props['modified'] = rootModified;
    }

    if (typeof props['byteSize'] === 'string' && props['byteSize'].trim() !== '') {
      const parsed = Number(props['byteSize']);
      if (!Number.isNaN(parsed)) {
        props['byteSize'] = parsed;
      }
    }

    const address = this.withDataAddressType(dist.dataAddress);
    const issued = (dist as Record<string, unknown>)['issued'];

    return {
      '@type': 'Distribution',
      ...(dist['@id'] ? { '@id': dist['@id'] } : {}),
      properties: props,
      ...(typeof issued === 'string' && issued ? { issued } : {}),
      ...(address ? { dataAddress: address } : {}),
    } as AssetDistribution;
  }

  private withDataAddressType(address?: DataAddress): DataAddress | undefined {
    return address?.type ? ({ '@type': 'DataAddress', ...address } as DataAddress) : undefined;
  }

  private readTitleProp(key: string): string | undefined {
    const fromCompact = this.initialProperties[key];
    if (typeof fromCompact === 'string' && fromCompact.trim()) {
      return fromCompact.trim();
    }
    return optionalLocalValue(this.asset?.properties as Record<string, unknown> | undefined, key);
  }

  private readDateField(
    source: Record<string, unknown> | undefined,
    compacted: Record<string, JsonValue>,
    key: 'issued' | 'modified',
  ): string {
    const fromSource = optionalLocalValue(source, key);
    if (fromSource) {
      return fromSource;
    }
    const fromCompacted = compacted[key];
    return typeof fromCompacted === 'string' && fromCompacted.trim() ? fromCompacted.trim() : '';
  }

}
