declare module '@pardnchiu/nanojson' {
  export interface JSONEditorConfig {
    id?: string;
    json?: Record<string, any> | any[];
    css?: string;
    file?: File;
    path?: string;
    title?: string;
    description?: string;
    fill?: boolean;
    button?: {
      import?: boolean;
      export?: boolean;
      reset?: boolean;
    };
    when?: {
      beforeRender?: () => boolean | void;
      rendered?: () => void;
      beforeUpdate?: () => boolean | void;
      updated?: () => void;
      beforeDestroy?: () => boolean | void;
    };
  }

  export class JSONEditor {
    body: HTMLElement;
    json: any;
    constructor(config: JSONEditorConfig);
    import(data: any): void;
    export(): void;
    reset(): void;
    enable(): void;
    disable(): void;
  }
}
