A partition is a set of sites that evolve under one model: a gene, a codon position, a whole alignment. There is a partition for each sequence file and for each character set of a NEXUS file.

Each partition has two models:

- a **substitution model**, which gives the relative rates at which one base replaces another;
- a model of **rate heterogeneity among sites**, which lets some sites change faster than others.

Partitions can share a substitution model, and then one set of its parameters is estimated from all of them. A partition given a separate copy has parameters of its own. Sharing suits partitions that are expected to evolve alike; separate copies suit, say, coding and non-coding regions.

Protein-coding sequences can be split further by codon position. Third positions usually change faster than first and second, because changes there are more often synonymous.

All the partitions share one tree. The entries below describe the models of the partition that is selected.
