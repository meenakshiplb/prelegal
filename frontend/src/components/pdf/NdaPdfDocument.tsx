import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { CoverPage } from "@/lib/nda/coverPage";
import type { StandardTerms } from "@/lib/nda/types";
import { PartyTable, Runs, styles } from "./shared";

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
        <PartyTable columns={["Party 1", "Party 2"]} rows={coverPage.partyRows} />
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
