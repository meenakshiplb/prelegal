import { Font, Link, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { PartyRow } from "@/lib/nda/coverPage";
import type { TextRun } from "@/lib/nda/types";

// Never split words with hyphens: legal text and addresses must read exactly as written.
Font.registerHyphenationCallback((word) => [word]);

const BORDER = "1pt solid #94a3b8";

export const styles = StyleSheet.create({
  page: { paddingTop: 48, paddingBottom: 54, paddingHorizontal: 60, fontFamily: "Times-Roman", fontSize: 10.5, lineHeight: 1.45 },
  title: { fontFamily: "Times-Bold", fontSize: 16, textAlign: "center", marginBottom: 10 },
  subtitle: { fontFamily: "Times-Bold", fontSize: 10, textAlign: "center", marginTop: -6, marginBottom: 10, color: "#475569" },
  paragraph: { textAlign: "justify", marginBottom: 8 },
  section: { marginTop: 6 },
  heading: { fontFamily: "Times-Bold", fontSize: 11.5 },
  hint: { fontFamily: "Times-Italic", fontSize: 9, color: "#475569" },
  bold: { fontFamily: "Times-Bold" },
  link: { color: "#3730a3" },
  small: { fontSize: 8.5, color: "#475569", marginTop: 8 },
  table: { marginTop: 8, borderTop: BORDER, borderLeft: BORDER },
  row: { flexDirection: "row" },
  cell: { borderRight: BORDER, borderBottom: BORDER, paddingVertical: 4, paddingHorizontal: 5, minHeight: 24 },
  labelCell: { width: "26%", fontFamily: "Times-Bold" },
  valueCell: { width: "37%" },
  clause: { textAlign: "justify", marginBottom: 7 },
});

export function Runs({ runs }: { runs: TextRun[] }) {
  return runs.map((run, i) => {
    if (run.href) {
      return (
        <Link key={i} src={run.href} style={styles.link}>
          {run.text}
        </Link>
      );
    }
    return (
      <Text key={i} style={run.bold ? styles.bold : undefined}>
        {run.text}
      </Text>
    );
  });
}

/** Signature table: one column per party. */
export function PartyTable({ columns, rows }: { columns: [string, string]; rows: PartyRow[] }) {
  return (
    <View style={styles.table} wrap={false}>
      <View style={styles.row}>
        <Text style={[styles.cell, styles.labelCell]} />
        {columns.map((column) => (
          <Text key={column} style={[styles.cell, styles.valueCell, styles.bold, { textAlign: "center" }]}>
            {column.toUpperCase()}
          </Text>
        ))}
      </View>
      {rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <View style={[styles.cell, styles.labelCell]}>
            <Text>{row.label}</Text>
            {row.hint && <Text style={styles.hint}>{row.hint}</Text>}
          </View>
          {row.values.map((value, i) => (
            <Text key={i} style={[styles.cell, styles.valueCell]}>
              {value}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}
