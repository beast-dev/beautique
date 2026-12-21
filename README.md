# BEAUtique

BEAUtique designs [BEAST X](https://beast.community) (v10.7.0 or later) analyses for genomic epidemiology of virus genomes and writes the BEAST XML file. It is a browser app and a command-line tool built on the same core, and every model it offers is a self-contained module that can be added without touching the rest of the code.

Status: early development. What it covers so far:

- **Data:** FASTA and NEXUS alignments (NEXUS character sets become partitions), and CSV or TSV tables of metadata about the taxa. Tip dates are read from taxon labels or a metadata column. When files are loaded, the Data panel of the app lists what was loaded from each, in outline, until the list is dismissed.
- **Taxa:** a table of the taxa that can be sorted and searched, from which taxa can be excluded from the analysis (and included again). Excluded taxa and their data are not written to the BEAST file.
- **Partitions:** several alignments, codon-position partitions, and linking or unlinking of substitution models and clocks between partitions, with relative rates estimated for partitions under one clock. In the app there is one partition for each file (or character set); its substitution model, rate heterogeneity and codon-position split are chosen together, as in BEAUti's Sites panel, with the choice of unlinking the substitution rates, the rate heterogeneity and the base frequencies across codon positions.
- **Taxon sets:** named groups of taxa, picked by filtering the taxon labels. Each has its tMRCA logged and can be constrained to be a clade.
- **Time scale:** one setting says how times are given: as calendar dates (yyyy-MM-dd), as decimal years, or as time before present (decimal years before the most recent sample). It is used for the transitions of timelines and for the dates of the taxa in the BEAST file. An optional origin date stands as the present in place of the most recent sample: ages and the epochs of timelines are counted back from it. Where the taxa have no dates there is no date for the present, and timelines are given in years before it; an origin date is then the date the tips are taken to have, and the transitions of timelines can be at dates.
- **Timelines:** named divisions of time into epochs, given as epochs of equal duration or as transitions in the time scale. Each is written as an `<epochs>` element, with a parameter of its transition times.
- **Substitution models:** HKY and GTR, with gamma rate heterogeneity.
- **Clocks:** strict; uncorrelated relaxed (lognormal, gamma, exponential); local clocks on clades (a rate for each chosen taxon set); local clocks in epochs (a rate for each epoch of a timeline); shrinkage local clock.
- **Tree priors:** constant-size, exponential-growth and logistic-growth coalescents (the growth models can log the doubling time that the growth rate comes to, in days, weeks, months or years), and a Bayesian skygrid whose population size changes between the epochs of a timeline (with dated tips one is made for it, fitted to the dates, unless one is chosen; without dates it asks for one); birth-death with serial sampling; birth-death-sampling with rates that change between the epochs of a timeline.
- **Traits:** a value for each taxon, read from a field of the taxon labels or from metadata columns. A discrete trait (a place, a host species) changes between its states along the tree, and its model is how it has the rates of those changes: symmetric or asymmetric, with BSSVS, or predicted by a generalized linear model with predictors and random effects; the states of ancestors can be reconstructed and Markov jumps counted. With places, this is discrete phylogeography. A continuous trait diffuses along the tree (homogeneous Brownian diffusion or a Cauchy, gamma or lognormal relaxed random walk), and its model is what its values are: a latitude and a longitude or two coordinates on a plane, which is continuous phylogeography, or any number of values that change together (multivariate). The values in use are summarised by their range, mean and standard deviation, and drawn: places on a map, two coordinates as a scatter plot, and other values two at a time.
- **Hamiltonian Monte Carlo:** one setting (MCMC step, or `--set mcmc.operatorStrategy=hmc`) switches on gradient-based operators for the models that have them: the skygrid, the lognormal relaxed clock, birth-death-sampling in epochs, and the lognormal relaxed random walk. The shrinkage local clock always uses them.
- **Output files:** the MCMC step names the files BEAST writes, and says whether it writes the operator analysis (`mcmc.operatorAnalysis`) and when it saves checkpoints of the chain: at the end (`mcmc.checkpointFinal`), as it runs (`mcmc.checkpointRegularly`, every `mcmc.checkpointEvery` states), both or never.
- **Settings:** priors, initial values and operators can be edited; analyses can be saved and reopened as project files.
- **BEAST files:** an existing BEAST XML file (written for v10.5.0 or later) can be loaded as an analysis, in the Project panel of the app or with `import` on the command line. Its data are loaded (taxa, tip dates, sequences, partitions, taxon sets, the values of traits) with the models in it that are recognised, and a report says what was loaded, what was not, and which elements of the file nothing was made of. A BEAST XML file can also be loaded for its data alone, in the Data panel or with `--data`: its taxa, sequences and traits are added to the analysis, whose models and settings are left as they are. See **Loading a BEAST file** below.
- **XML preview:** the app shows the BEAST file beside the settings as they are changed, without the sequence data. An element that is repeated 20 times or more in a row (the taxa, the sequences, the taxa of a large taxon set) is shown once, with a control under it that shows the others where they are and hides them again.
- **Guide:** the other tab of the panel that holds the XML preview explains the panel in the main window: what it is for, and then each part of it that is on the page, so that the text follows the controls as options show or replace them. An (i) button beside a control brings the Guide forward at its entry. The models have their background there, with their mathematics and the papers to cite, as links to their DOIs; a module supplies the text for its own model (see [docs/writing-modules.md](docs/writing-modules.md#guide-text)).
- **Templates:** ready-made designs for common questions (outbreak growth rate, population history, codon-partitioned coding sequence, discrete and continuous phylogeography, reproductive number through time). A template asks for a few settings and decides the rest. Any analysis can be saved as a template and applied to other data, in the app or on the command line.
- **Extra modules:** models that are not built in can be loaded from JavaScript files, in the app and on the command line.
- **Languages:** the app, the messages of the command line (`--lang`) and the text of modules can be shown in other languages. The BEAST file, and the names of parameters and operators, are always English. A module's author decides whether to provide translations; what is not translated is shown in English.

## Getting started

The app runs in the browser at <https://rambaut.github.io/beautique/>, with nothing to install. To run it locally or to use the command line:

Requires Node.js 22 or later.

```
npm install
npm run dev          # the app, at http://localhost:5173
npm run build        # builds the CLI and the app (packages/app/dist)
```

Command line:

```
node packages/cli/dist/beautique.js generate --data examples/data/YFV.fasta
node packages/cli/dist/beautique.js generate --data examples/data/YFV.fasta --codon 12+3 \
    --set models.clock.module=clock.uncorrelated --set models.treePrior.module=treePrior.skygrid
node packages/cli/dist/beautique.js generate --data examples/data/YFV.fasta \
    --clade 'Trinidad=_Trinidad$' --timeline 'eras=1980-01-01,1995-06-15' \
    --set models.clock.module=clock.localClade --set models.clock.clades=Trinidad \
    --set models.treePrior.module=treePrior.episodicBirthDeathSampling --set models.treePrior.timeline=eras
node packages/cli/dist/beautique.js generate --data examples/data/YFV.fasta \
    --metadata examples/data/YFV_metadata.tsv --discrete-trait country=country \
    --continuous-trait location=latitude,longitude
node packages/cli/dist/beautique.js generate --data examples/data/YFV.fasta \
    --metadata examples/data/YFV_metadata.tsv --discrete-trait country=country \
    --predictors country=examples/data/YFV_distances.tsv --predictors country=examples/data/YFV_country_predictors.tsv
node packages/cli/dist/beautique.js generate --data examples/data/YFV.fasta --set mcmc.operatorStrategy=hmc \
    --set models.clock.module=clock.uncorrelated --set models.treePrior.module=treePrior.skygrid
node packages/cli/dist/beautique.js templates         # the built-in templates
node packages/cli/dist/beautique.js generate --template skygrid-relaxed --data examples/data/YFV.fasta \
    --timeline decades=8x10years --set models.treePrior.timeline=decades
node packages/cli/dist/beautique.js describe skygrid-relaxed   # a template's settings, their paths, and what it expects of the data
node packages/cli/dist/beautique.js template YFV.beautique.json --ask models.clock.rateMode \
    --description 'My design'                         # make a template from a project saved by the app
node packages/cli/dist/beautique.js import analysis.xml   # make a project (analysis.beautique.json) from a BEAST XML file
node packages/cli/dist/beautique.js generate --template skygrid-relaxed --data analysis.xml   # the data of a BEAST XML file, with the models of a template
node packages/cli/dist/beautique.js modules           # available modules
node packages/cli/dist/beautique.js --help
```

`generate` starts from a template, attaches the data files, applies any `--set path=value` settings and writes `<name>.xml`. `--template` takes the name of a built-in template or a template file; without it the template called `default` is used. A project file saved from the app can be given as the template, in which case no data files are needed.

`template` makes a template from a project file: the design without the data. `--ask path` (repeatable) lists the settings to ask for when the template is used; without it the template asks for the analysis name and the chain length. `describe` lists the settings of a template or project with their paths, marks the ones it asks for, and says what the template expects of the data.

`--taxon-set name=pattern` defines a taxon set from the taxa whose labels match a regular expression (or `name=@file` for a file listing them), and `--clade` does the same and constrains the set to be a clade. `--exclude pattern` (or `--exclude @file`) leaves the matching taxa out of the analysis: they and their sequences, dates and trait values are not written to the BEAST file, and taxon sets defined after it do not include them. `--timeline name=spec` defines a timeline: `12x1months` for equal epochs, a comma-separated list of dates, or `ago:0.5,1,2` for times in years before the most recent sample. `--origin date` sets the origin of the time scale: a date (yyyy-MM-dd or a decimal year), not before the most recent sample, that ages and epochs are counted back from. `--time-scale calendar|decimal|age` sets the time scale: how the dates of the taxa are written in the BEAST file (yyyy-MM-dd, decimal years, or years before the most recent sample), and with `age`, dates in timelines are written as times before the most recent sample. Settings that refer to a taxon set or timeline take its name.

`--metadata file` loads a table (CSV or TSV with a header row; the first column identifies the taxon). `--discrete-trait name=source` and `--continuous-trait name=source,source` add a trait, where a source is the name of a metadata column, or `field:N` for the Nth field of the taxon label (`field:-1` for the last, `field:N:_` to split on `_`). The model of a trait called `name` has the settings `models.trait-name.*`. `--date-column name` reads the sampling dates from a metadata column. `--predictors trait=file` (repeatable) models the rates between the states of a discrete trait with a GLM, with the predictors in the file (see **Predictor** below for the layouts of file). They are used as the app uses them when they are first read: as logarithms when all the values are above zero, and standardized unless they are 0 or 1 throughout. For other choices, set up the predictors in the app and give the saved project or template with `--template`.

### Loading a BEAST file

A BEAST XML file is loaded in the Project panel of the app (choose it, or drop it there), or with `import file.xml` on the command line, which writes a project file (`-o`; by default `<name>.beautique.json`) and prints the report. The project can be opened in the app or given to `generate` with `--template`.

This recovers the data and the choices of model from a file for which there is no project. It is not a second format for projects: an analysis loaded from a file need not write the same file again, although one that BEAUtique wrote with the models below does. What is loaded:

- **Data.** The taxa; nucleotide alignments; the dates of the taxa and their attributes (`<attr>`), as a table of metadata made from the file, from which the dates and the values of traits are then read (an attribute of several numbers, such as coordinates, becomes a column for each); partitions, from the `<patterns>` of the file, with those that are the codon positions of the same sites together as one partition split by codon position; taxon sets, and which of them are constrained to be clades; the timelines (`<epochs>`) that BEAUtique writes.
- **Models**, from the elements they are written as, for BEAST v10.5.0 or later:

  | In the file | In BEAUtique |
  |---|---|
  | `HKYModel`, `gtrModel`; frequencies that are estimated or all equal | HKY, GTR, and the base frequencies option |
  | `siteModel` with `gammaShape`; `freeRateSiteRateModel` | Gamma or free rates, with the number of categories |
  | `strictClockBranchRates` | Strict clock |
  | `discretizedBranchRates` or `arbitraryBranchRates` with a lognormal, gamma or exponential distribution | Uncorrelated relaxed clock |
  | `constantSize`, `exponentialGrowth` or `logisticGrowth` in a `coalescentLikelihood`; `gmrfSkyGridLikelihood`; `birthDeathSerialSampling` | Constant size, exponential growth, logistic growth, Bayesian skygrid, birth-death with serial sampling |
  | `doublingTime` of the growth rate of the growth model (and a `productStatistic` of it and a number, for units other than days) | The logging of the doubling time, and its units |
  | `attributePatterns` with a `generalSubstitutionModel` | A discrete trait: symmetric or asymmetric rates, BSSVS, reconstructed states, Markov jumps |
  | `traitDataLikelihood` with a `multivariateDiffusionModel` | A continuous trait: homogeneous, Cauchy, gamma or lognormal relaxed random walk, jitter, great-circle distances |

  Which partitions share a substitution model or a clock, and what the codon positions of a partition share, are as in the file. A clock rate that the file fixes is fixed.
- **MCMC settings.** The chain length, how often it is logged, the operator analysis, the checkpoints, whether the operators are Hamiltonian Monte Carlo ones, and the stem of the names of the output files.
- **Priors and initial values, by id.** A parameter of the analysis that has the same id as a parameter of the file (`kappa`, `clock.rate`, `constant.popSize`) is given the prior and the initial value it has in the file. This goes by the ids alone, so it also holds for the parameters of modules that are not built in.

What is not loaded is said in the report: models that are not in the table (local clocks, birth-death-sampling in epochs, a GLM of the rates of a discrete trait, a proportion of invariant sites, codon and amino acid models, the models of modules that are not built in) are left as those of a new analysis, each with a note that names the element; a starting tree that is given, uncertain or estimated tip dates, and dates in units other than years likewise. Operators are not read: the analysis has its own. Every element at the top level of the file that nothing was made of is listed by name and id. A file for a version of BEAST before v10.5.0 has its data loaded, with a warning that its models may not be recognised.

The importer stands apart from the modules: it knows the elements above from a table (`packages/modules/src/import/beast-xml.ts`), and does not ask a module what it writes. A model that a module of one's own writes as one of those elements is therefore read as the built-in model.

#### The data of a BEAST file alone

A BEAST XML file that is chosen or dropped in the Data panel of the app, or given to `generate` with `--data`, is loaded for its data, which is added to whatever data the analysis has. The models and the settings of the analysis are not changed, and nothing is read of those of the file. What is added:

- **The taxa**, with their dates and attributes as a table of metadata, as above.
- **The sequences, as partitions.** Each nucleotide alignment, with the partitions it has in the file (stretches of sites, and splits by codon position). The partitions have the models that those of any alignment added to the analysis have: those of its first partition, or of the template. What the codon positions share is a choice of model, so they share nothing; a partition that a template already splits by codon position keeps the template's split.
- **The traits.** Each attribute that the file analyses as a discrete or a continuous trait becomes a trait, with the model of a new trait of its kind. Where the analysis has a trait of that name and kind that has no values yet (the trait of a template, waiting for its data), that trait takes the values and keeps its model; a trait that has values is left as it is.

Where the dates are read from is a setting, so it stays as it is, with one exception: an analysis that has no dates of its own (it has no data yet, or the way a template reads dates finds none in the taxa) reads those of the file. Dates are read from one place, so the taxa of a dated file that is added to dated data have no dates until that is settled in the Tip dates panel. The list of what was loaded, which the Data panel shows for any file of data, says of a BEAST file what it has of data that was not loaded, and where its dates are when they are not used; the command line prints the same. Taxon sets, timelines, MCMC settings and priors are not loaded this way: load the file in the Project panel for those.

## Layout

| Path | Contents |
|---|---|
| `packages/core` | Document format, module API, option schemas and validation, data import, the XML generation pipeline. No DOM or node dependencies. |
| `packages/modules` | The built-in modules and templates. |
| `packages/app` | The Svelte single-page app. |
| `packages/cli` | The node command-line tool. |
| `examples` | Example data (sequences and a metadata table), a template and two drop-in modules. |
| `docs` | The guide to writing a module, a tutorial that adds one, and how languages work and are added. |

## Concepts

**Document.** One JSON format describes an analysis: the data, the partitions, the model instances in use and their options, any overrides of priors and operators, and the MCMC settings. See `packages/core/src/document.ts`. A project file is a document with its sequence data included.

**Partition.** A set of alignment columns with a substitution model, an optional rate heterogeneity model and a clock. Partitions that point at the same model instance share its parameters. When there is more than one model of a kind, each one's XML ids are prefixed with the names of its partitions (`CP1+2.kappa`). A partition can be split by codon position into two or three classes. The classes are then separate partitions in the document, each marked with `codon`, but are shown and edited as one: they always have the same models (those of the first class), each has a relative rate of its own, and `codon.link` says which parameters they share: the rates of the substitution model, the base frequencies, or the rate heterogeneity among sites. A shared parameter is defined once, by the first class, and referred to by the others. As in BEAUti, nothing is shared unless it is asked for.

**Template.** A document without data. Settings it gives a value for are fixed, settings it omits take the module's default, and settings listed under `template.ask` are the ones to ask for when the template is applied to a dataset. A template keeps what does not depend on particular data: the models, a codon-position split, priors and operators, timelines, where dates and traits are read from (a label field, or a named column of the first metadata table), and the names and constraints of taxon sets, whose taxa are filled in for each dataset. In the app, choosing a template shows four steps: Template, Data, Settings (what the template asks for) and Generate; "Show all steps" brings back the rest. The Save as template step makes a template from the current analysis. The built-in templates are written in code, in `packages/modules/src/templates.ts`.

**Taxa.** Taxon labels may hold metadata in delimited fields, usually separated by `|`. One field, normally the first, is the key that links a taxon across files. The taxa of an analysis are the union of the keys in all files; a partition that lacks a taxon is written as missing data.

**Metadata table.** A CSV or TSV file with a row for each taxon. One column, the first unless changed, holds the taxon key or the whole taxon label: a row is matched to the taxon with exactly that key or, failing that, the taxon with exactly that whole label. Rows for taxa that have no sequence add those taxa to the analysis, or can be ignored. Project files include the tables.

**Trait.** A named value for each taxon and the model that analyses it. The value comes from one source for a discrete trait, or one source per dimension for a continuous one; a source is a field of the taxon label or a column of a metadata table, so the two are interchangeable. The value is written on each taxon as `<attr name=...>`, and the trait's name prefixes the XML ids of its model (`country.rates`). Taxa with no value are treated as unknown. See `packages/core/src/traits.ts`.

**Predictor.** A value for each rate between the states of a discrete trait, for a generalized linear model (GLM) of those rates: the log of each rate is a sum of the predictors, each times a coefficient that is estimated, with BSSVS to find the predictors that are needed. A predictor is a value for each pair of states (a matrix: the distance between two places), or a value for each state (the size of its population), which is used for the state a change is from, the state it is to, or both. Predictors are read from files in the GLM designer of the Traits step, which is shown when the rates of a discrete trait are set to be predicted. A file is a table with tabs, commas or spaces between its values, in one of four layouts: a matrix with the states along the top and down the side, from the state of the row to the state of the column, and a row for each state with a column for each predictor (the two layouts BEAUti reads); a matrix with the states down the side only (a PHYLIP distance matrix); or a list of pairs of states with a column for each predictor. Each predictor can be renamed, left out, used as its logarithm and standardized. A predictor may have values for more states than the trait has, and is kept with the project or template as it was read; the design matrix is worked out for the states of the trait when the BEAST file is written. The model can also have random effects, one for each rate, with a normal or Laplace prior or a normal prior whose precision is estimated. `examples/data` has predictors for the example data in three of the layouts. See `packages/core/src/predictors.ts`.

**Taxon set.** A named subset of the taxa, kept in the document so that any model can refer to it. Its name is its XML id. Sets marked as clades are enforced with a monophyly constraint, and the starting tree is built to satisfy them; two such sets must be nested or disjoint.

**Timeline.** A named division of time into epochs, kept in the document so that several models can share it. Whatever way it is given, it resolves to transition times in years before the most recent sample, which is what BEAST's models take. Epoch 1 is the most recent and the last epoch has no end. Each timeline is written to the BEAST file as an `<epochs>` element (new in BEAST X v10.7.0) in the form it was given: a number of epochs and a duration, calendar dates, or times before the most recent sample. The element holds a parameter of the transition times, `<name>.epochs.times`, for models to use.

**Time scale.** The document's `timeScale` is `calendar`, `decimal` or `age`. It decides how the transitions of timelines are entered in the app and how the date of each taxon is written: `<date value="2020-03-23"/>`, a decimal year running forwards, or a time before the most recent sample running backwards. Decimal years, ages and transition times are written to five decimal places, which is about five minutes and so keeps the hour. With calendar dates, a tip date that was not given to the day (a month, a year or a decimal year) is written as a decimal year. See `packages/core/src/timeline.ts`. The document's `timeOrigin` is an optional date that stands as the present. It is written as `<date id="origin">` at the top of the BEAST file, in the time scale in use, and each `<epochs>` element that counts back from the present is given it as its `origin`. With time before present the origin is not used: times are counted back from the most recent sample. The transition times that models are given are always heights from the most recent sample, where the height of the tree is zero, so an origin later than the most recent sample makes them smaller; a transition that falls at or after the most recent sample, where there is no tree, is left out of the BEAST file and of what models are given, so epoch 1 is the most recent epoch that the tree reaches. (It is an error if every transition does.) Where no taxon has a date, the origin is the date the tips are taken to have: a timeline of dates is then written as an `<epochs>` element with its dates and that `origin`, which BEAST takes as the time of the tips, and the others count back from the tips and are given no origin. Without an origin there is then no date for the present, and a timeline of dates is an error.

**Module.** One model or feature: a substitution model, a clock, a tree prior. A module declares its options, the parameters it introduces with their default priors, the operators on them, and the XML it contributes. The pipeline assembles the contributions in BEAST's block order and writes the priors, operator schedule and logs from what the modules declared.

## Languages

[docs/translating.md](docs/translating.md) explains how text is translated, what is always English, and how to add a language. In short: all text is in catalogs keyed by name, English being the source; core and modules pass the interface messages (a key and values) and never finished sentences; and `?lang=en-XA` shows a pseudo-language in which any text that has not been through a catalog stands out. French is the one other language so far; it has not yet been checked by a native speaker, so the app does not offer it, and it is shown by adding `?lang=fr` to the address.

## Writing a module

A module is a plain object. Built-in modules are files named `*.module.ts` under `packages/modules/src/<slot>/` and are discovered at build time; nothing else needs editing. `packages/modules/src/substitution/hky.module.ts` is a good one to copy.

```ts
import { defineModule } from '@beautique/core';

export default defineModule({
  apiVersion: 1,
  id: 'siteHeterogeneity.gamma',
  slot: 'siteHeterogeneity',
  label: 'Gamma',
  options: {
    categories: { type: 'integer', label: 'Number of rate categories', default: 4, min: 2, max: 32 },
  },
  parameters: () => [
    { name: 'alpha', value: 0.5, lower: 0, prior: { type: 'exponential', mean: 0.5 } },
  ],
  operators: (ctx) => [
    { key: 'alpha.scale', element: 'scaleOperator', tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 1, children: [ctx.paramRef('alpha')] },
  ],
  generate: (ctx) => ({
    siteModel: [ctx.xml.el('gammaShape', { gammaCategories: ctx.options.categories }, [ctx.param('alpha')])],
  }),
});
```

- `options` is a schema. The app builds the form from it and the same validation runs in the app and the CLI. Field types so far: `text`, `integer`, `real`, `boolean`, `choice`, each with bounds or patterns; `taxonSetRef` and `timelineRef`, which let the user choose from the taxon sets and timelines of the analysis; and `predictors`, the predictors of a GLM, which the app edits with its GLM designer. Any field can have a `visibleWhen` condition, or several.
- `parameters` and `operators` are declarations, not XML: the pipeline writes the priors, the operator schedule and the log columns from them, and they are what the Priors and Operators steps of the app let the user change.
- `generate` returns XML element trees keyed by section. The sections and the full API are documented in `packages/core/src/module-api.ts`.
- `refs` publishes reference elements that other modules need, such as `treeModel` or `branchRates`; `ctx.ref(name)` fetches one.
- `ctx.taxonSet(id)` and `ctx.timeline(id)` turn the value of a reference option into the set's XML id and size, or the timeline's transition times, epoch labels and the XML ids of its `<epochs>` element and transition-time parameter. `packages/modules/src/clock/local-clade.module.ts` and `epoch.module.ts` show both.
- A module in the `trait` slot declares the `traitType` it handles and reads `ctx.trait` for the trait's name, dimension and states. It writes its model in the `traitModel` section, which comes after the tree likelihoods of the sequence data. `packages/modules/src/trait/` has the two built-in ones.
- A module with gradient-based operators sets `supportsHmc` and returns them from `operators` when `ctx.operatorStrategy` is `hmc`; `packages/modules/src/hmc.ts` has a helper for the operator element. `ctx.priorRef(name)` gives a reference to a parameter's prior for use in a gradient, whatever prior the user has chosen; the prior is then written with an id before the operators. A clock whose operators need gradients of the sequence likelihood publishes the fact `usePreOrder: true`, which the pipeline applies to that clock's tree likelihood. `packages/modules/src/treePrior/skygrid.module.ts` and `clock/uncorrelated.module.ts` are examples.
- `facts` publishes plain values for other modules, and `ctx.fact(name)` reads one. The birth-death tree priors use it to ask the starting tree for a root below their time of origin.

A module that uses only its `ctx` needs no imports, so it can be shipped as a single JavaScript file and loaded without rebuilding BEAUtique: with `--module file.js` on the command line, or with "Load module files" in the Template step of the app. A module file is a program, so load only files you trust. `examples/modules/` has two:

```
node packages/cli/dist/beautique.js generate \
    --module examples/modules/jc69.module.js \
    --template examples/templates/jc69-strict-constant.json \
    --data examples/data/YFV.fasta
node packages/cli/dist/beautique.js generate --module examples/modules/tn93.module.js \
    --data examples/data/YFV.fasta --set models.substitution.module=substitution.tn93
```

[docs/writing-modules.md](docs/writing-modules.md) is a guide that builds the TN93 module step by step and describes the rest of the module API. [docs/tutorial-free-rates-module.md](docs/tutorial-free-rates-module.md) is a tutorial for the author of a BEAST model: it takes the XML that the free rates model of rate heterogeneity needs and shows how a module generates it from the settings in BEAUtique.

## Testing

```
npm test                      # unit and golden-file tests (Vitest)
npm run typecheck
npm run e2e                   # browser test (Playwright); PW_CHANNEL=chrome uses an installed Chrome
npm run beast -- out/YFV.xml  # run a generated file in a local BEAST build ($BEAST_HOME or ../BEAST)
npm run check:beast           # generate every model combination and template in scripts/check-beast.mjs and run each in BEAST;
                              # each file is also loaded with "import" and written again, and run where it is not the same file
```

When a change to the XML output is intended, update the golden files with `npx vitest run -u` and review the diff.
