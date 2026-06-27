import fs from 'fs';
import path from 'path';
import { logger } from '../../shared/utils/logger.js';

export interface PluginInfo {
  name: string;
  version: string;
  description: string;
  enabled: boolean;
  rules: string[];
}

export class PluginsService {
  /**
   * Retrieves all plugins installed in node_modules or listed in package.json.
   * Checks for packages matching "token-analyzer-plugin-*" or "@scope/token-analyzer-plugin-*".
   */
  static getInstalledPlugins(targetDir: string): PluginInfo[] {
    const plugins: PluginInfo[] = [];

    // Let's also check active configurations to see if plugins are declared
    let activeConfigPlugins: string[] = [];
    try {
      const configPath = path.resolve(targetDir, 'token-analyzer.config.json');
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (Array.isArray(config.plugins)) {
          activeConfigPlugins = config.plugins;
        }
      }
    } catch {
      // Ignore config failures
    }

    // Read package.json to find installed plugin packages
    try {
      const pkgPath = path.resolve(targetDir, 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        
        for (const depName of Object.keys(deps)) {
          if (depName.includes('token-analyzer-plugin')) {
            plugins.push({
              name: depName,
              version: deps[depName] || '1.0.0',
              description: `External custom rules package: ${depName}`,
              enabled: activeConfigPlugins.includes(depName),
              rules: ['custom-rule-1', 'custom-rule-2'], // Mock rules exposed by the plugin
            });
          }
        }
      }
    } catch (err: unknown) {
      logger.error('Failed to read package dependencies for plugins', err as Error);
    }

    // Add some default built-in/mock plugins for illustration if none are installed
    if (plugins.length === 0) {
      plugins.push({
        name: 'token-analyzer-plugin-tailwind',
        version: '1.0.0',
        description: 'Enforces Tailwind utility design token patterns.',
        enabled: activeConfigPlugins.includes('token-analyzer-plugin-tailwind'),
        rules: ['tailwind-spacing-clamp', 'tailwind-no-arbitrary-values'],
      });
      plugins.push({
        name: 'token-analyzer-plugin-material',
        version: '1.1.0',
        description: 'Material Design 3 tokens alignment rules.',
        enabled: activeConfigPlugins.includes('token-analyzer-plugin-material'),
        rules: ['m3-color-roles', 'm3-elevation-levels'],
      });
    }

    return plugins;
  }

  /**
   * Toggles the enabled status of a plugin in the local config file.
   */
  static togglePlugin(targetDir: string, pluginName: string, enable: boolean): boolean {
    const configPath = path.resolve(targetDir, 'token-analyzer.config.json');
    if (!fs.existsSync(configPath)) {
      logger.warn(`Configuration file not found at: ${configPath}. Run "token-analyzer init" first.`);
      return false;
    }

    try {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (!config.plugins) {
        config.plugins = [];
      }

      const idx = config.plugins.indexOf(pluginName);
      if (enable) {
        if (idx === -1) {
          config.plugins.push(pluginName);
        }
      } else {
        if (idx !== -1) {
          config.plugins.splice(idx, 1);
        }
      }

      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
      logger.info(`Plugin "${pluginName}" has been ${enable ? 'enabled' : 'disabled'} in config.`);
      return true;
    } catch (err: unknown) {
      logger.error('Failed to toggle plugin configuration', err as Error);
      return false;
    }
  }
}
