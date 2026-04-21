import { randomBytes } from 'crypto'
import { uuidv7, uuidv4 } from 'uuidv7'

/**
 * Utility class for generating UUIDs, including UUID v7 (time-ordered)
 */
export class IdGenerator {
  /**
   * Generate a UUID v7 (time-ordered UUID)
   * UUID v7 provides better database performance due to time-based ordering
   * Format: XXXXXXXX-XXXX-7XXX-XXXX-XXXXXXXXXXXX
   * Where the first 48 bits are a timestamp, followed by version and random data
   * 
   * @returns A UUID v7 string
   */
  static generateUUIDv7(): string {
    return uuidv7()
  }

  /**
   * Generate a standard UUID v4 (random UUID)
   * @returns A UUID v4 string
   */
  static generateUUIDv4(): string {
    return uuidv4()
  }

  /**
   * Generate a short random ID (for session tokens, etc.)
   * @param length - Length of the ID (default: 32)
   * @returns A random string ID
   */
  static generateRandomId(length: number = 32): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    let result = ''
    const bytes = randomBytes(length)
    
    for (let i = 0; i < length; i++) {
      result += chars.charAt(bytes[i] % chars.length)
    }
    
    return result
  }

  /**
   * Validate if a string is a valid UUID format
   * @param uuid - The string to validate
   * @returns True if valid UUID format, false otherwise
   */
  static isValidUUID(uuid: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-7][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    return uuidRegex.test(uuid)
  }

  /**
   * Extract timestamp from UUID v7
   * @param uuidv7 - A UUID v7 string
   * @returns Date object representing the timestamp, or null if invalid
   */
  static extractTimestampFromUUIDv7(uuidv7: string): Date | null {
    if (!this.isValidUUID(uuidv7)) {
      return null
    }

    // Check if it's version 7
    if (uuidv7[14] !== '7') {
      return null
    }

    try {
      // Extract timestamp from first 12 hex characters (48 bits)
      const timestampHex = uuidv7.replace(/-/g, '').slice(0, 12)
      const timestamp = parseInt(timestampHex, 16)
      return new Date(timestamp)
    } catch {
      return null
    }
  }
}

// Export convenience functions for direct use
export const generateUUIDv7 = IdGenerator.generateUUIDv7
export const generateUUIDv4 = IdGenerator.generateUUIDv4
export const generateRandomId = IdGenerator.generateRandomId
export const isValidUUID = IdGenerator.isValidUUID
export const extractTimestampFromUUIDv7 = IdGenerator.extractTimestampFromUUIDv7
