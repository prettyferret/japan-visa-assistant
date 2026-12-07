export class LocalModelError extends Error {
  constructor(
    message: string,
    readonly fatal = false,
  ) {
    super(message);
    this.name = "LocalModelError";
  }
}
