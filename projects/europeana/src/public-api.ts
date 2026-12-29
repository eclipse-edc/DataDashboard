/*
 * Public API Surface of europeana
 *
 * It is the entry point for @europeana/dashboard Angular library.
 * Main purpose is to explicitly define which components, services, directives, and types from
 * library are accessible to the outside world (i.e., applications that consume the library).
 *
 */

//export * from './lib/europeana';

/*Customized 'asset' related classes,constants*/
export { EuropeanaAssetViewComponent } from './assets/europeana-asset-view.component';
export { EuropeanaAssetCreateComponent } from './assets/europeana-asset-create.component';
export { EuropeanaAssetCardComponent } from './assets/europeana-asset-card.component';
export { EuropeanaAssetService } from './assets/europeana-asset.service';

/*Customized 'policy' related classes*/
export type { EuropeanaPolicyDefinitionInput } from './policies/europeana-policy-definition-input';
export { EuropeanaPolicyCreateComponent } from './policies/europeana-policy-create.component';
export { EuropeanaPolicyViewComponent } from './policies/europeana-policy-view.component';
export { EuropeanaPolicyCardComponent } from './policies/europeana-policy-card.component';

export { provideEuropeanaDashboard } from './europeana-dashboard-provider';

/* Customized contract-definition related classes */
export { EuropeanaContractDefinitionCreateComponent } from './contract-definitions/europeana-contract-definition-create.component';
export { EuropeanaContractDefinitionCardComponent } from './contract-definitions/europeana-contract-definition-card.component';
export { EuropeanaContractDefinitionsViewComponent } from './contract-definitions/europeana-contract-definitions-view.component';

/* Customized catalog related classes */
export { EuropeanaCatalogCardComponent } from './catalog/europeana-catalog-card.component';
export { EuropeanaCatalogViewComponent } from './catalog/europeana-catalog-view.component';
export { EuropeanaContractNegotiationComponent } from './catalog/europeana-contract-negotiation.component';

/* Pluggable DCAT properties field group */
export {
  DCAT_FIELDS,
  DCAT_FORM_FIELDS,
  dcatPropertyKeys,
} from './dcat';
export type { DcatField } from './dcat';
