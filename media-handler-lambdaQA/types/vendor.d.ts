declare module 'gs' {
  interface GhostscriptBuilder {
    batch(): GhostscriptBuilder;
    nopause(): GhostscriptBuilder;
    option(value: string): GhostscriptBuilder;
    executablePath(path: string): GhostscriptBuilder;
    device(name: string): GhostscriptBuilder;
    output(path: string): GhostscriptBuilder;
    input(path: string): GhostscriptBuilder;
    exec(callback: (err: Error | null, stdout: string, stderr: string) => void): void;
  }

  function gs(): GhostscriptBuilder;
  export default gs;
}

declare module 'deepai' {
  type ColorizerResult = {
    output_url: string;
  };

  const deepai: {
    setApiKey(apiKey: string): void;
    callStandardApi(
      method: string,
      input: { image: NodeJS.ReadableStream },
    ): Promise<ColorizerResult>;
  };

  export default deepai;
}

declare module 'chmod' {
  function chmod(path: string, mode: { execute?: boolean }): void;
  export default chmod;
}
