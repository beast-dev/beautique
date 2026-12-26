BEAUtique designs an analysis and writes it as a BEAST XML file. This panel is where a design begins: with a name, and with a saved project, an existing BEAST file or a choice of blocks.

- A **project** is a design saved from BEAUtique together with its data. Opening one puts everything back as it was. **Save project**, in the bar at the top, writes one.
- A **BEAST XML file** is read for its data and for the models in it that are recognised. It is not a copy of that analysis: a report lists what was loaded and what was not, and each panel is worth looking over afterwards.
- **Blocks** are ready-made parts of an analysis (a substitution model, a clock, a tree prior, a model for a trait) that are combined, one of each kind.

The panels listed on the left are in the order in which an analysis is usually built: the data, then what is known of the taxa (dates, sets, traits), then the models, and last the priors, the operators and the chain. None of them has to be visited. Every setting has a default, and [Generate](step:generate) says whether anything is still missing.

The other tab of this panel, **XML preview**, is the BEAST file as the design stands: it changes as the design does.
