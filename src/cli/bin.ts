#!/usr/bin/env node

/* eslint-disable no-console */
import { Command } from 'commander';
import readline from 'readline';
import chalk from 'chalk';
import { 
  cmdScan, 
  cmdValidate, 
  cmdReport, 
  cmdDashboard, 
  cmdAnalyze,
  cmdInit,
  cmdDoctor,
  cmdConfig,
  cmdHistory,
  cmdPlugins
} from './commands/index.js';
import { startWatchMode } from './watch-mode.js';
import { loadConfig } from './config-loader.js';

const program = new Command();

program
  .name('token-analyzer')
  .description('Production-grade Static Analyzer and Compliance Validator for Design Tokens')
  .version('1.0.0');

// Subcommand: scan
program
  .command('scan')
  .description('Recursively parse codebase and print registered token usages statistics')
  .argument('[project-path]', 'Directory path of target project', './')
  .option('-c, --config <path>', 'Path to custom token-analyzer.config.json file')
  .option('-w, --watch', 'Watch codebase files for modifications and trigger scan re-runs')
  .action(async (projectPath, options) => {
    if (options.watch) {
      const config = await loadConfig(options.config);
      await cmdScan(projectPath, options).catch(() => {});
      startWatchMode(projectPath, config.ignoredFolders, async () => {
        await cmdScan(projectPath, options).catch(() => {});
      });
    } else {
      await cmdScan(projectPath, options);
    }
  });

// Subcommand: validate
program
  .command('validate')
  .description('Execute validation engine diagnostic rules and check compliance violations')
  .argument('[project-path]', 'Directory path of target project', './')
  .option('-c, --config <path>', 'Path to custom token-analyzer.config.json file')
  .option('-w, --watch', 'Watch codebase files for modifications and trigger validation re-runs')
  .option('-s, --silent', 'Suppress validation reports printed to standard console logs', false)
  .option('--rule <rules...>', 'Rule severity or state overrides (e.g. hardcoded-color=off)')
  .action(async (projectPath, options) => {
    await cmdValidate(projectPath, options);
  });

// Subcommand: report
program
  .command('report')
  .description('Generate and export diagnostic compliance analysis files (JSON, CSV, HTML, Markdown, PDF)')
  .argument('[project-path]', 'Directory path of target project', './')
  .option('-c, --config <path>', 'Path to custom token-analyzer.config.json file')
  .option('-e, --export <formats>', 'Comma-separated export formats: json,csv,html,md,pdf', 'json')
  .option('-o, --output <type>', 'Legacy single-format alias (json|csv|html)', '')
  .option('-d, --output-dir <dir>', 'Output directory for report files', './reports')
  .option('-s, --silent', 'Suppress all console reporting outputs', false)
  .action(async (projectPath, options) => {
    await cmdReport(projectPath, options);
  });

// Subcommand: analyze
program
  .command('analyze')
  .description('Run complete token analysis diagnostics with rule overrides')
  .argument('[project-path]', 'Directory path of target project', './')
  .option('-c, --config <path>', 'Path to custom token-analyzer.config.json file')
  .option('--rule <rules...>', 'Rule severity or state overrides (e.g. hardcoded-color=off)')
  .option('-w, --watch', 'Watch codebase files for modifications and trigger validation re-runs')
  .option('-d, --dashboard', 'Automatically launch visual dashboard server and browser page', false)
  .option('-e, --export <formats>', 'Comma-separated export formats to write to output folder')
  .option('-o, --output <dir>', 'Reports export destination output directory path', './reports')
  .option('-s, --silent', 'Suppress all diagnostic messages printed to standard output', false)
  .action(async (projectPath, options) => {
    await cmdAnalyze(projectPath, options);
  });

// Subcommand: dashboard
program
  .command('dashboard')
  .description('Launch the local static analyzer UI dashboard developer environment')
  .action(async () => {
    await cmdDashboard();
  });

// Subcommand: init
program
  .command('init')
  .description('Scaffold and initialize configuration files and reports folders')
  .argument('[project-path]', 'Directory path of target project', './')
  .action(async (projectPath) => {
    await cmdInit(projectPath);
  });

// Subcommand: doctor
program
  .command('doctor')
  .description('Verify system versions, configurations, rules plugins, and compatibility')
  .argument('[project-path]', 'Directory path of target project', './')
  .action(async (projectPath) => {
    await cmdDoctor(projectPath);
  });

// Subcommand: config
program
  .command('config')
  .description('View, edit, validate, or reset the local configuration file')
  .argument('[action]', 'Action to perform: view, validate, reset, edit', 'view')
  .argument('[key]', 'Configuration path key to edit (e.g. report.output)')
  .argument('[value]', 'Configuration key value to save')
  .action(async (action, key, value) => {
    await cmdConfig('./', action, key, value);
  });

// Subcommand: history
program
  .command('history')
  .description('Display history trend, snapshots, and run comparisons')
  .argument('[action]', 'Action to perform: view, compare, reset', 'view')
  .argument('[snap1]', 'Snapshot timestamp A for comparison')
  .argument('[snap2]', 'Snapshot timestamp B for comparison')
  .action(async (action, snap1, snap2) => {
    await cmdHistory('./', action, snap1, snap2);
  });

// Subcommand: plugins
program
  .command('plugins')
  .description('List, enable, disable or inspect rule plugin packages')
  .argument('[action]', 'Action: list, enable, disable, info', 'list')
  .argument('[pluginName]', 'Name of target plugin')
  .action(async (action, pluginName) => {
    await cmdPlugins('./', action, pluginName);
  });

// Interactive Terminal Menu Loop when no subcommand is given
function showInteractiveMenu() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const promptChoice = () => {
    console.log(chalk.bold.cyan('\n=== Design Token Analyzer Interactive CLI ==='));
    console.log('1. Run Diagnostics (analyze)');
    console.log('2. Run Compliance Validation (validate)');
    console.log('3. Generate Export Reports (report)');
    console.log('4. View Historical Trend & Compare (history)');
    console.log('5. Manage Settings Config (config)');
    console.log('6. View Rules Plugins (plugins)');
    console.log('7. Run System Diagnostics Healthcheck (doctor)');
    console.log('8. Scaffold Configuration (init)');
    console.log('9. Exit\n');

    rl.question('Select option (1-9): ', async (answer) => {
      const choice = answer.trim();
      if (choice === '9') {
        console.log(chalk.green('Goodbye!'));
        rl.close();
        process.exit(0);
      }

      rl.close(); // Close to free terminal stream before command run

      try {
        switch (choice) {
          case '1':
            await cmdAnalyze('.', {});
            break;
          case '2':
            await cmdValidate('.', {});
            break;
          case '3':
            await cmdReport('.', { export: 'json,html,md,csv' });
            break;
          case '4':
            await cmdHistory('.', 'view');
            break;
          case '5':
            await cmdConfig('.', 'view');
            break;
          case '6':
            await cmdPlugins('.', 'list');
            break;
          case '7':
            await cmdDoctor('.');
            break;
          case '8':
            await cmdInit('.');
            break;
          default:
            console.log(chalk.red('Invalid choice. Select from 1 to 9.'));
        }
      } catch (e: unknown) {
        console.log(chalk.red(`Error running command: ${(e as Error).message}`));
      }

      // Re-run loop
      setTimeout(() => {
        showInteractiveMenu();
      }, 1000);
    });
  };

  promptChoice();
}

// Parse args or redirect to interactive menu if none provided
if (process.argv.length <= 2) {
  showInteractiveMenu();
} else {
  program.parse(process.argv);
}
