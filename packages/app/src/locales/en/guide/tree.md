The tree prior is a model of the process that generated the tree. It gives the probability of a tree, along with the times of its nodes, before the sequences are looked at, and its parameters describe the population that the samples came from.

- **Coalescent** models treat the samples as a small part of a large population and follow their lineages back in time. Lineages find common ancestors faster in a small population than in a large one, so the tree holds a record of the effective size of the population, $N_e$, through time. The models here differ in how that size is allowed to change.
- **Birth-death** models follow the process forwards. A lineage gives rise to another (a transmission), ends (a recovery or a death), or is sampled, each at a rate that is estimated. They suit an epidemic of which a good part has been sampled.

Time is in years, so rates are per year, and a population size is the product $N_e\tau$ of the effective size and the generation time in years.

The **starting tree** is only where the chain begins. It should not affect the result, but a chain cannot start from a tree that the models find impossible.
