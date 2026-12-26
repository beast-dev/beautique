The data of an analysis are aligned sequences, and whatever else is known of each taxon that a model can use: when it was sampled, where, and so on.

- **Sequence files** are alignments in FASTA or NEXUS format. Each file becomes a partition of the data, and so does each character set of a NEXUS file.
- **Metadata files** are tables in CSV or TSV format, with a row for each taxon. Their columns can supply sampling dates in [Tip dates](step:dates) and traits in [Traits](step:traits).
- A **BEAST XML file** gives its taxa, their sequences and what it says of them.

### Taxon keys

Files are joined by taxon. The *taxon key* is what names a taxon in every file: the whole of its label, or one field of the label when the label has several fields with a delimiter between them, as in `KY785455|Brazil|2016-03-01`. A row of metadata belongs to the taxon with the same key. The taxa of the analysis are all the taxa of all the files.

### Leaving taxa out

Taxa can be left out of an analysis without the files being edited. They are selected in the table, by hand or by what a column holds, and excluded. An excluded taxon is not written to the BEAST file, and neither are its sequences or its other data.
