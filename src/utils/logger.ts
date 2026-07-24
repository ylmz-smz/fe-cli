import pc from 'picocolors';

type SummaryRow = readonly [label: string, value: string];

export const logger = {
  info: (msg: string) => console.log(pc.cyan('i'), msg),
  success: (msg: string) => console.log(pc.green('✔'), msg),
  warn: (msg: string) => console.log(pc.yellow('⚠'), msg),
  error: (msg: string) => console.error(pc.red('✖'), msg),
  step: (msg: string) => console.log(pc.blue('→'), msg),
  section: (title: string) => console.log(`\n${pc.bold(pc.cyan(title))}`),
  summary: (title: string, rows: SummaryRow[]) => {
    const width = Math.max(...rows.map(([label]) => label.length));
    console.log(`\n${pc.bold(pc.green(title))}`);
    for (const [label, value] of rows) {
      console.log(`  ${pc.dim(label.padEnd(width))}  ${value}`);
    }
  },
};
