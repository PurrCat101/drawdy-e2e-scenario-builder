export function toTsv(rows: string[][]): string {
    const quote = (v: string) => /[\t\r\n"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    return rows.map(row => row.map(quote).join("\t")).join("\n");
}
