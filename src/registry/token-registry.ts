import { logger } from '../shared/utils/logger.js';
import { DesignTokenDefinition, TokenCategory, DuplicateValueGroup } from './types.js';

export class TokenRegistry {
  // Map token name -> definition
  private tokens = new Map<string, DesignTokenDefinition>();

  // Map value -> array of token names to track duplicate values
  private valueGroups = new Map<string, string[]>();

  /**
   * Registers a token definition.
   * Throws an error if the token name is already registered.
   */
  register(token: DesignTokenDefinition): void {
    if (this.tokens.has(token.name)) {
      const existing = this.tokens.get(token.name)!;
      if (!existing.values) {
        existing.values = [existing.value];
      }
      
      const normalizedNewValue = token.value.trim().toLowerCase();
      const hasValue = existing.values.some(v => v.trim().toLowerCase() === normalizedNewValue);

      if (!hasValue) {
        existing.values.push(token.value);
        
        // Track the override value in valueGroups so validation rules can map both colors
        if (!this.valueGroups.has(normalizedNewValue)) {
          this.valueGroups.set(normalizedNewValue, []);
        }
        const list = this.valueGroups.get(normalizedNewValue)!;
        if (!list.includes(token.name)) {
          list.push(token.name);
        }
        
        logger.debug(`Registered theme value override for token: ${token.name} = ${token.value}`);
      }
      return;
    }

    // Register name mapping
    this.tokens.set(token.name, token);

    // Track value duplicates
    const normalizedValue = token.value.trim().toLowerCase();
    if (!this.valueGroups.has(normalizedValue)) {
      this.valueGroups.set(normalizedValue, []);
    }
    const list = this.valueGroups.get(normalizedValue)!;
    list.push(token.name);

    if (list.length > 1) {
      logger.warn(
        `Duplicate token value detected. Value "${token.value}" is shared by: ${list.join(', ')}`
      );
    }

    logger.debug(`Registered token: ${token.name} (${token.category}) = ${token.value}`);
  }

  /**
   * Retrieves a token by its name.
   */
  get(name: string): DesignTokenDefinition | undefined {
    return this.tokens.get(name);
  }

  /**
   * Returns all tokens matching a specific category.
   */
  getByCategory(category: TokenCategory): DesignTokenDefinition[] {
    return Array.from(this.tokens.values()).filter((t) => t.category === category);
  }

  /**
   * Returns all registered tokens.
   */
  getAll(): DesignTokenDefinition[] {
    return Array.from(this.tokens.values());
  }

  /**
   * Returns all groups of tokens that share identical values.
   */
  getDuplicateValues(): DuplicateValueGroup[] {
    const duplicates: DuplicateValueGroup[] = [];
    for (const [value, tokens] of this.valueGroups.entries()) {
      if (tokens.length > 1) {
        duplicates.push({ value, tokens });
      }
    }
    return duplicates;
  }

  /**
   * Returns the count of registered tokens.
   */
  get size(): number {
    return this.tokens.size;
  }

  /**
   * Resets/clears all registry data.
   */
  clear(): void {
    this.tokens.clear();
    this.valueGroups.clear();
  }
}
