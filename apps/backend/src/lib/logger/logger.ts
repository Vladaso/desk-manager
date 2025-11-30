export class Logger {
  private readonly name: string

  constructor(name: string) {
    this.name = name
  }

  debug(message: string, ...args: unknown[]) {
    console.debug(`[${this.name}] ${message}`, ...args)
  }

  info(message: string, ...args: unknown[]) {
    console.info(`[${this.name}] ${message}`, ...args)
  }

  warn(message: string, ...args: unknown[]) {
    console.warn(`[${this.name}] ${message}`, ...args)
  }

  error(message: string, ...args: unknown[]) {
    console.error(`[${this.name}] ${message}`, ...args)
  }
}
