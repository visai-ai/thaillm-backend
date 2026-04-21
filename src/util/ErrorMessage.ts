/**
 * ErrorMessage class for standardized error responses
 * Usage: new ErrorMessage("Some error message")
 */
export class ErrorMessage {
  public readonly error: string
  public readonly timestamp: string

  constructor(message: string) {
    this.error = message
    this.timestamp = new Date().toISOString()
  }

  /**
   * Convert to plain object for JSON response
   */
  toJSON() {
    return {
      error: this.error,
      timestamp: this.timestamp
    }
  }

  /**
   * Convert to string
   */
  toString(): string {
    return this.error
  }
}

export default ErrorMessage
