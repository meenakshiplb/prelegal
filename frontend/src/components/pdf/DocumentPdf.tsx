import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { DocumentCover } from "@/lib/documents/cover";
import type { DocumentTerms } from "@/lib/documents/types";
import { PartyTable, Runs, styles } from "./shared";

/** Any supported document as a PDF: a page per signed part, then the standard terms. */
export function DocumentPdf({ cover, terms }: { cover: DocumentCover; terms: DocumentTerms }) {
  return (
    <Document title={cover.title} author="Prelegal" subject={`Common Paper ${cover.title}`}>
      {cover.parts.map((part, i) => (
        <Page key={part.title} size="LETTER" style={styles.page}>
          <Text style={styles.title}>{cover.title}</Text>
          <Text style={styles.subtitle}>{part.title.toUpperCase()}</Text>
          <Text style={styles.paragraph}>{part.intro}</Text>
          {part.sections.map((section) => (
            <View key={section.heading} style={styles.section}>
              {part.sections.length > 1 || section.heading !== part.title ? (
                <Text style={[styles.heading, { marginBottom: 4 }]}>{section.heading}</Text>
              ) : null}
              {section.rows.map((row) => (
                <View key={row.label} style={{ marginBottom: 5 }} wrap={false}>
                  <Text style={styles.bold}>{row.label}</Text>
                  <Text>{row.value}</Text>
                </View>
              ))}
            </View>
          ))}
          <Text style={[styles.paragraph, { marginTop: 12 }]}>{part.signingStatement}</Text>
          <PartyTable columns={cover.roles} rows={part.partyRows} />
          {i === cover.parts.length - 1 && (
            <Text style={styles.small}>
              <Runs runs={cover.attribution} />
            </Text>
          )}
        </Page>
      ))}

      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{terms.heading}</Text>
        {terms.blocks.map((block, i) => (
          <Text key={i} style={[styles.clause, { marginLeft: Math.min(block.depth, 3) * 16, marginTop: block.depth === 0 ? 6 : 0 }]}>
            {block.label} <Runs runs={block.runs} />
          </Text>
        ))}
      </Page>
    </Document>
  );
}
