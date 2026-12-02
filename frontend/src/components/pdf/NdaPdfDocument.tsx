import { Document, Font, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { CoverPage } from "@/lib/nda/coverPage";
import type { StandardTerms, TextRun } from "@/lib/nda/types";

// Never split words with hyphens: legal text and addresses must read exactly as written.
Font.registerHyphenationCallback((word) => [word]);

const BORDER = "1pt solid #94a3b8";

const styles = StyleSheet.create({
  page: { paddingTop: 48, paddingBottom: 54, paddingHorizontal: 60, fontFamily: "Times-Roman", fontSize: 10.5, lineHeight: 1.45 },
  title: { fontFamily: "Times-Bold", fontSize: 16, textAlign: "center", marginBottom: 10 },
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

function Runs({ runs }: { runs: TextRun[] }) {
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


/** The completed Mutual NDA as a PDF: cover page, then the standard terms. */
export function NdaPdfDocument({ coverPage, terms }: { coverPage: CoverPage; terms: StandardTerms }) {
  return (
    <Document title={coverPage.title} author="Prelegal" subject="Common Paper Mutual NDA Version 1.0">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{coverPage.title}</Text>
        <Text style={styles.paragraph}>
          <Runs runs={coverPage.intro} />
        </Text>

        {coverPage.sections.map((section) => (
          <View key={section.heading} style={styles.section} wrap={false}>
            <Text style={styles.heading}>{section.heading}</Text>
            {section.hint && <Text style={styles.hint}>{section.hint}</Text>}
            {section.lines.map((line, i) => (
              <Text key={i}>{line.text}</Text>
            ))}
          </View>
        ))}

        <Text style={[styles.paragraph, { marginTop: 12 }]}>{coverPage.signingStatement}</Text>
        <View style={styles.table} wrap={false}>
          <View style={styles.row}>
            <Text style={[styles.cell, styles.labelCell]} />
            <Text style={[styles.cell, styles.valueCell, styles.bold, { textAlign: "center" }]}>PARTY 1</Text>
            <Text style={[styles.cell, styles.valueCell, styles.bold, { textAlign: "center" }]}>PARTY 2</Text>
          </View>
          {coverPage.partyRows.map((row) => (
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
        <Text style={styles.small}>
          <Runs runs={coverPage.attribution} />
        </Text>
      </Page>

      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{terms.heading}</Text>
        {terms.clauses.map((clause) => (
          <Text key={clause.number} style={styles.clause}>
            {clause.number}. <Text style={styles.bold}>{clause.title}</Text>. <Runs runs={clause.body} />
          </Text>
        ))}
        <Text style={styles.small}>
          <Runs runs={terms.attribution} />
        </Text>
      </Page>
    </Document>
  );
}
