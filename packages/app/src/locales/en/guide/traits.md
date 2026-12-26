A trait is a value for each taxon that is analysed along with the sequences: where it was sampled, the host it came from, a measurement. The trait is taken to have changed along the branches of the same tree as the sequences, so the tree and the history of the trait are estimated together and each informs the other.

- A **discrete** trait is one of a set of states, such as a country or a host species. Its model gives the rates of change between the states. For places, this is discrete phylogeography.
- A **continuous** trait is one or more numbers, such as a latitude and a longitude. Its model is a random walk along the branches. For coordinates, this is continuous phylogeography.

The values come from a field of the taxon labels or from a column of a metadata table loaded in [Data](step:data). A taxon with no value is still in the analysis: its value is treated as unknown.

Each trait has a model of its own, with a rate of its own. The entries below describe the model that is chosen for the trait that is selected.
