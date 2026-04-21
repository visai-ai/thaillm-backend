import * as bcrypt from 'bcryptjs'

/**
 * Utility class for password hashing and verification using bcrypt
 */
export class HashUtil {
  private static readonly SALT_ROUNDS = 12

  /**
   * Hash a plain text password
   * @param password - The plain text password to hash
   * @returns Promise resolving to the hashed password
   */
  static async hashPassword(password: string): Promise<string> {
    return await bcrypt.hash(password, HashUtil.SALT_ROUNDS)
  }

  /**
   * Verify a plain text password against a hashed password
   * @param password - The plain text password to verify
   * @param hashedPassword - The hashed password to compare against
   * @returns Promise resolving to true if passwords match, false otherwise
   */
  static async verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
    return await bcrypt.compare(password, hashedPassword)
  }

  /**
   * Generate a random salt with the configured number of rounds
   * @returns Promise resolving to the generated salt
   */
  static async generateSalt(): Promise<string> {
    return await bcrypt.genSalt(HashUtil.SALT_ROUNDS)
  }
}

// Export convenience functions for direct use
export const hashPassword = HashUtil.hashPassword
export const verifyPassword = HashUtil.verifyPassword
export const generateSalt = HashUtil.generateSalt
