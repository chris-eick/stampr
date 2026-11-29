export class StamprError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StamprError'
  }
}
