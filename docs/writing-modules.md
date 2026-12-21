# Writing a module

A module adds one model to BEAUtique: a substitution model, a clock, a tree prior, a trait model. This guide builds one from nothing, the TN93 substitution model, and then covers the parts of the API that the example does not need. The finished file is `examples/modules/tn93.module.js`.

For a worked example of adding a built-in module, starting from the BEAST XML a model needs, see the [free rates tutorial](tutorial-free-rates-module.md).

You need to know the BEAST XML for your model. BEAUtique takes care of everything around it: the form in the app, validation, priors, the operator schedule, the logs, partition prefixes on ids, templates and the command line.

## How a module fits in

A module is a plain JavaScript object. It does not write a file; it *declares* things and the pipeline assembles them:

| The module declares | BEAUtique does |
|---|---|
| `options`: the settings a user can change | Builds the form, validates values, exposes each setting as `models.<instance>.<option>` for `--set` and templates |
| `parameters`: names, starting values, bounds, default priors | Writes the `<prior>` block and the log columns; lists them in the Priors step, where the user can change them |
| `operators`: the moves on those parameters | Writes the `<operators>` block; lists them in the Operators step |
| `generate`: XML elements for named sections | Places each section in BEAST's block order |
| `refs`: elements other modules need to point at this one | Hands them to the modules that ask with `ctx.ref(name)` |

Every function receives a context, `ctx`, with the option values and the helpers it needs. Because nothing is imported, a module can be a single `.js` file that is loaded without rebuilding BEAUtique.

## Step 1: the smallest module that works

A module needs an API version, an id, the slot it fills, a label, and a `generate` function. A substitution model must also publish a `substitutionModel` reference, which is how the site model finds it.

```js
export default {
  apiVersion: 1,
  id: 'substitution.tn93',
  slot: 'substitution',
  label: 'TN93',
  description: 'Separate rates for the two kinds of transition (A-G and C-T) relative to transversions.',

  refs: (ctx) => ({ substitutionModel: ctx.xml.ref('TN93Model', ctx.id('tn93')) }),

  generate: (ctx) => {
    const { el } = ctx.xml;
    return {
      substitutionModel: [
        el('TN93Model', { id: ctx.id('tn93') }, [
          el('frequencies', {}, [
            el('frequencyModel', { dataType: 'nucleotide' }, [
              el('frequencies', {}, [el('parameter', { id: ctx.id('frequencies'), value: '0.25 0.25 0.25 0.25' })]),
            ]),
          ]),
          el('kappa1', {}, [el('parameter', { id: ctx.id('kappa1'), value: 2, lower: 0 })]),
          el('kappa2', {}, [el('parameter', { id: ctx.id('kappa2'), value: 2, lower: 0 })]),
        ]),
      ],
    };
  },
};
```

Three things to notice:

- **`ctx.xml.el(name, attributes, children)`** builds an element. There is no string templating: the pipeline indents and escapes. `ctx.xml.ref(name, id)` builds `<name idref="id"/>` and `ctx.xml.comment(text)` a comment.
- **`ctx.id('tn93')`** makes an XML id. With one substitution model it is `tn93`; when the alignment is split by codon position and there are two, it becomes `CP1+2.tn93` and `CP3.tn93`. Always make ids this way, and never write a bare id.
- **`substitutionModel`** is the name of a section. The sections, in output order, are listed in `packages/core/src/module-api.ts`.

Try it:

```
node packages/cli/dist/beautique.js generate --module tn93.module.js \
    --data examples/data/YFV.fasta --set models.substitution.module=substitution.tn93
```

This already runs in BEAST, but nothing is estimated: the parameters have no priors and no operators, so they stay at their starting values.

## Step 2: parameters

Declare the parameters and let the pipeline write them. A parameter with a `prior` is estimated; the prior you give is the default, and the user can change it.

```js
  parameters: (ctx) => [
    {
      name: 'kappa1',
      description: 'TN93 A-G transition rate relative to transversions',
      value: 2,
      lower: 0,
      prior: { type: 'logNormal', mu: 1, sigma: 1.25 },
    },
    {
      name: 'kappa2',
      description: 'TN93 C-T transition rate relative to transversions',
      value: 2,
      lower: 0,
      prior: { type: 'logNormal', mu: 1, sigma: 1.25 },
    },
    {
      name: 'frequencies',
      description: 'Base frequencies',
      value: [0.25, 0.25, 0.25, 0.25],
      prior: { type: 'dirichlet', alpha: 1, sumsTo: 1 },
    },
  ],
```

In `generate`, replace each hand-written `<parameter>` with `ctx.param(name)`, which writes the defining element with the id, value and bounds from the declaration:

```js
          el('kappa1', {}, [ctx.param('kappa1')]),
          el('kappa2', {}, [ctx.param('kappa2')]),
```

Use `ctx.param` exactly once for each parameter, where it is defined, and `ctx.paramRef(name)` everywhere else. The priors now appear in the `<prior>` block and the Priors step, and the parameters are logged. The prior types are `logNormal`, `normal`, `gamma`, `exponential`, `laplace`, `uniform`, `dirichlet`, `ctmcScale` and `oneOnX`; see `PriorSpec` in `module-api.ts` for what each takes.

In the Priors step the user chooses among the kinds of prior that suit the parameter. By default these are the kinds with some density within the parameter's `lower` and `upper` bounds, so give the bounds; a parameter whose default is `dirichlet` is offered that or `uniform`, and `ctmcScale` is offered only where it is the default. To offer a different set, list it: `priors: ['logNormal', 'gamma', 'exponential']`. The default is always offered. The step also draws the density of the chosen prior, cut off at the bounds, with its mean, median and quantiles.

## Step 3: operators

An operator declaration names the BEAST element, its weight, its tuning attribute if it has one, and its children. `key` identifies it within the module, so that the user's changes to its weight or tuning are remembered.

```js
  operators: (ctx) => [
    ...['kappa1', 'kappa2'].map((name) => ({
      key: `${name}.scale`,
      element: 'scaleOperator',
      tuning: { name: 'scaleFactor', value: 0.75 },
      weight: 1,
      children: [ctx.paramRef(name)],
    })),
    {
      key: 'frequencies.deltaExchange',
      element: 'deltaExchange',
      tuning: { name: 'delta', value: 0.01 },
      weight: 1,
      children: [ctx.paramRef('frequencies')],
    },
  ],
```

The module now does what a built-in one does.

## Step 4: options

Options are the settings shown to the user. Each is a field with a type, a label and a default; the app draws the control and the same validation runs in the app and on the command line.

```js
  options: {
    frequencies: {
      type: 'choice',
      label: 'Base frequencies',
      default: 'estimated',
      choices: [
        { value: 'estimated', label: 'Estimated' },
        { value: 'equal', label: 'All equal (fixed)' },
      ],
    },
    linkKappas: { type: 'boolean', label: 'Start both transition rates at the same value', default: true },
    kappa2: {
      type: 'real',
      label: 'Initial C-T transition rate',
      default: 2,
      min: 0,
      exclusiveMin: true,
      visibleWhen: { field: 'linkKappas', equals: false },
    },
  },
```

`ctx.options` holds the values with defaults filled in, and `parameters`, `operators` and `generate` can all depend on them. Here the frequencies lose their prior and their operator when they are fixed:

```js
    const estimated = ctx.options.frequencies === 'estimated';
    ...
      {
        name: 'frequencies',
        value: [0.25, 0.25, 0.25, 0.25],
        prior: estimated ? { type: 'dirichlet', alpha: 1, sumsTo: 1 } : undefined,
        log: estimated,
      },
```

A parameter without a prior is a fixed value. `visibleWhen` hides a field, and skips its validation, until another field has a given value (`equals`), any value but one (`notEquals`) or one of several (`in`). An array of conditions shows the field only when all of them hold.

| Field type | Value | Constraints |
|---|---|---|
| `text` | string | `required`, `pattern`, `minLength`, `maxLength` |
| `integer`, `real` | number | `min`, `max`, `step`, `units`; `optional` allows it to be left empty; `real` also has `exclusiveMin` and `exclusiveMax`; an `integer` that is `grouped` is shown in the app with its thousands separated (10,000,000) |
| `boolean` | true or false | |
| `choice` | one of `choices` | |
| `taxonSetRef` | the id of a taxon set, or with `multiple` an array of ids | `required` |
| `timelineRef` | the id of a timeline | `required` |
| `predictors` | a list of the predictors of a GLM (for a module in the `trait` slot) | |

For a reference field, `ctx.taxonSet(value)` gives the set's XML id and size, and `ctx.timeline(value)` the transition times and epoch labels. Every timeline is also written near the top of the file as an `<epochs>` element, which holds a parameter of the transition times (heights in years, in increasing order); `epochsId` and `timesId` are their XML ids, so a model that takes either can refer to it with `ctx.xml.ref('epochs', timeline.epochsId)` or `ctx.xml.ref('parameter', timeline.timesId)`. `packages/modules/src/clock/local-clade.module.ts` and `epoch.module.ts` show both.

## Step 5: use it

On the command line, `--module file.js` loads a module file, and can be repeated. In the app, the Template step has a **Load module files** button. Either way the module then appears wherever the built-in ones do, its settings can be put in a template's list of settings to ask for, and a template or project can name it:

```
node packages/cli/dist/beautique.js generate --module examples/modules/tn93.module.js \
    --data examples/data/YFV.fasta --set models.substitution.module=substitution.tn93 \
    --set models.substitution.frequencies=equal
node packages/cli/dist/beautique.js describe --module examples/modules/tn93.module.js \
    --set models.substitution.module=substitution.tn93      # its settings and their paths
npm run beast -- YFV.xml       # run it in a local BEAST build
```

A module file runs as a program, with whatever the app or the command line can do. BEAUtique loads one only when the user asks it to, and users should load only files they trust. A project or template that uses a module does not contain it: load the module file first, then open the project.

A file can hold several modules by exporting an array of them as its default.

To make a module built-in instead, save it as `packages/modules/src/<slot>/<name>.module.ts` and wrap the object in `defineModule` from `@beautique/core` for type checking. Files with that name are found at build time; nothing else needs editing. Add a case to `packages/modules/test/generate.test.ts` and to `scripts/check-beast.mjs`.

## Guide text

The Guide is the tab beside the XML preview. It explains whatever is in the main window, and a module supplies what it says of its model:

| Field | Where it is shown |
|---|---|
| `description` | under the name of the model: what the model is, in a sentence or two |
| `guide` | after the description: as much as is worth saying. Markdown |
| `references` | after the guide: what to cite, each a link to its DOI |
| `help` of an option | an entry of its own under the model's, which the (i) beside the option goes to |
| `guide` of an option | after its `help`. Markdown |
| `help` of a choice | listed in the entry of its option |

An entry is in the Guide for as long as its control is on the page. The entry of an option with `visibleWhen` comes and goes with the option, and the entries of a model are replaced when another model is chosen. Nothing has to be written for that.

```js
  description: 'Separate rates for the two kinds of transition (A-G and C-T) relative to transversions.',
  guide: String.raw`TN93 gives each of the two kinds of transition a rate of its own, relative to the transversions: $\kappa_1$ for changes between A and G, and $\kappa_2$ for changes between C and T. The rate of change from base $i$ to base $j$ is

$$
q_{ij} \propto \begin{cases} \kappa_1\,\pi_j & \text{between A and G} \\ \kappa_2\,\pi_j & \text{between C and T} \\ \pi_j & \text{for a transversion} \end{cases}
$$

where $\pi_j$ is the frequency of base $j$. With $\kappa_1 = \kappa_2$ it is the HKY model.`,
  references: [
    {
      text: 'Tamura K, Nei M (1993) Estimation of the number of nucleotide substitutions in the control region of mitochondrial DNA in humans and chimpanzees. Mol Biol Evol 10:512–526.',
      doi: '10.1093/oxfordjournals.molbev.a040023',
    },
  ],
```

- **Markdown** is GitHub's: paragraphs, `**bold**`, `*italic*`, lists, `` `code` ``, headings, tables and links. HTML is not markup here, and is shown as it is written. Images are not shown.
- **Mathematics** is TeX between dollar signs: `$\kappa$` within a line, and `$$ … $$` on lines of its own for a formula that is set out by itself. It is drawn by [KaTeX](https://katex.org/docs/supported), so what KaTeX reads is what can be written; TeX that it cannot read is shown as it was written. Give the guide as a `String.raw` template, as above, so that the backslashes are not taken by JavaScript. A dollar sign that is a dollar sign is `\$`.
- **Links.** `[text](https://…)` opens in a new tab. `[Timelines](step:timelines)` goes to a panel of the app, by the id of its step: `start`, `data`, `dates`, `taxonSets`, `timelines`, `traits`, `partitions`, `clock`, `tree`, `priors`, `operators`, `mcmc`, `generate`, `saveTemplate`. A DOI written bare, `doi:10.1093/molbev/mss265`, is a link to the paper.
- **References** are each the citation in full (`text`) and its DOI (`doi`: the DOI alone, with no `https://doi.org/` before it), or a `url` when it has no DOI. They are the same in every language. `citation`, a single line of text, is still read: it is shown as one reference with no link.
- `description`, and the `help` of an option or a choice, are short, and are *patterns* (see [Translations](#translations)): braces have a meaning in them, so mathematics belongs in a `guide`, which is taken exactly as it is written.

A built-in module keeps its guide out of its code. A file `<name>.guide.md` beside `<name>.module.ts` is its guide, and `<name>.guide.fr.md` is the same in French. `node scripts/check-references.mjs` looks up every DOI of the built-in and example modules at Crossref and checks that it is of the paper it is given for.

## Translations

A module is written in English, as above. Its text can also be given in other languages; that is up to you, and anything not translated is shown in English. Add a `translations` object: for each language, the text by key.

```js
  translations: {
    fr: {
      label: 'TN93',
      description: 'Des taux distincts pour les deux types de transition (A-G et C-T), relatifs aux transversions.',
      'options.frequencies.label': 'Fréquences des bases',
      'options.frequencies.choices.estimated': 'Estimées',
      'options.frequencies.choices.equal': 'Toutes égales (fixées)',
      'parameters.kappa1': 'Taux des transitions A-G de TN93, relatif aux transversions',
    },
  },
```

The keys follow the definition:

| Key | The text of |
|---|---|
| `label`, `description`, `guide` | the module |
| `options.<name>.label`, `.help`, `.guide`, `.units` | an option |
| `options.<name>.choices.<value>` | a choice of an option |
| `options.<name>.choices.<value>.help` | what the choice means |
| `parameters.<name>` | a parameter's `description`, when it is written as plain text |
| `messages.<name>` | a message made with `ctx.msg` |
| `values.<key>` | the name of a value of a continuous trait, from `traitValues` |

Not translated: the names of parameters and operators, operator labels, references, and anything in the BEAST file.

A `guide` is translated whole, as markdown, and is not a pattern: its braces are those of its mathematics.

A translator may also choose to leave terms in English that are well established in the literature and in BEAST, the name of the model above all: leave `label` out and it is shown as you wrote it. See "What a translator may leave in English" in [translating.md](translating.md).

Text that has values in it, such as a problem that names a taxon set or a description that depends on an option, is made with `ctx.msg(name, english, values)`. The English is a pattern with the values in braces (the syntax is in [translating.md](translating.md)), and a translation of it goes under `messages.<name>`:

```js
  validate: (ctx) =>
    ctx.data.ntax < 4
      ? [{ severity: 'warning', message: ctx.msg('fewTaxa', 'TN93 has little to go on with {n, plural, one {# taxon} other {# taxa}}', { n: ctx.data.ntax }) }]
      : [],
  // …
  translations: { fr: { 'messages.fewTaxa': 'TN93 a peu d’information avec {n, plural, one {# taxon} other {# taxons}}' } },
```

A message used as text, in a template literal or a comment, reads as English: `ctx.xml.comment(`${ctx.msg(…)}`)` writes English into the BEAST file in every language, which is what is wanted there. Plain strings still work everywhere a message does; they are simply not translated.

Someone else can translate your module without changing it. A translation file has the same shape, with the modules by id, and is loaded like a module (`--module` on the command line, "Load module files" in the app):

```js
export default {
  translations: {
    de: {
      'substitution.tn93': { description: '…', 'options.frequencies.label': 'Basenfrequenzen' },
    },
  },
};
```

## Blocks

A block is a ready-made part of an analysis that the app offers in its Project step, where an analysis is built quickly by choosing one block of each kind: a substitution process, a molecular clock, a tree model, the evolution of a trait. Choosing a block changes that part of the design in the analysis as it stands and leaves the rest, and the data, alone. A module file can offer blocks of its own, usually to put its module to use in one press.

A block is an object with an `id`, a `category`, a `title`, a `description` and two functions:

```js
const MODULE = 'substitution.tn93';
const substitutionModels = (doc) => doc.components.filter((component) => component.slot === 'substitution');

export default {
  id: 'substitution.tn93',
  category: 'substitution',
  title: 'TN93',
  description: 'Two rates of transition and one of transversion, for every partition.',
  apply(doc) {
    for (const model of substitutionModels(doc)) {
      if (model.module !== MODULE) {
        model.module = MODULE;
        model.options = {};
      }
    }
  },
  isOn: (doc) => substitutionModels(doc).every((model) => model.module === MODULE),
};
```

| Part | What it is for |
|---|---|
| `category` | The group it is listed with: `substitution`, `clock`, `tree` or `traits`, or a name of your own, which is shown as you write it |
| `apply(doc, data)` | Puts the block in, changing the document in place. `data` has the `alignments` and `tables` that are loaded, for a block that reads something from them |
| `isOn(doc)` | Whether the analysis is as the block leaves it. Nothing records that a block was chosen: the document is asked, so a block shows as chosen however the design came to be that way |
| `remove(doc)` | Optional. Takes the block out again, for a block that adds something (a trait, a split by codon position). A block without it is one of several ways to set the same thing, and is taken out by choosing another |
| `conflicts` | Optional. The ids of blocks it cannot be used with; it cannot be chosen while one of them is in the analysis |
| `translations` | Optional. `{ fr: { title, description } }` |

A file's default export can be a block, a module, or an array of both. [examples/modules/tn93-block.module.js](../examples/modules/tn93-block.module.js) is the block above; load it with `tn93.module.js`.

A block is not a template. A template is a whole design saved without data, which says what data and settings must be given to use it; it is made in the Save as template step, mainly for the command line (`--template`).

## The rest of the API

**Slots.** `substitution`, `siteHeterogeneity` and `clock` belong to partitions; `tree`, `startingTree` and `treePrior` to the tree; `trait` to one trait. The slot decides where in the app the module is offered and what `ctx.prefix` is.

**References between modules.** `refs` publishes elements under well-known names, and `ctx.ref(name)` fetches one, throwing if no module in use provides it. The names in use are `treeModel`, `allInternalNodeHeights`, `startingTree`, `branchRates` and `substitutionModel`. A clock, for example, publishes `branchRates` and asks for `treeModel`.

**Operator settings.** In the Operators step the user can change an operator's weight and the starting value of its `tuning` attribute, and switch its adaptation off (written as `autoOptimize="false"`). Three more things are declared where they apply:

- `dimension: { size, of }` says how many things the operator moves among, so that the weight can be given as a multiple of it: `{ size: ctx.data.ntax, of: ctx.msg('tips', 'tips') }` for a tree move. Without it, the dimension is the number of values of the parameters the operator's XML refers to. `weightPerDimension: true` makes `weight` such a multiple by default.
- `tuning.target: { name, value }` is for an operator whose XML takes a target acceptance rate: the name of the attribute and BEAST's default, for example `{ name: 'targetAcceptance', value: 0.234 }` for `subtreeLeap`. The attribute is written only when the user changes the rate.
- `options` is a schema, like a module's, of other settings: each is written as the attribute of its name, in place of one of that name in `attrs`. `packages/modules/src/hmc.ts` is an example. Their text is translated with the keys `operators.<key>.options.<name>.label` and `.help`.

**Facts.** `facts` publishes plain values for other modules, read with `ctx.fact(name)`. The birth-death tree priors publish `startingRootHeight` so that the starting tree is built below their time of origin.

**Checks.** `validate(ctx)` returns issues that the option schema cannot express, each with a severity, a message and, from `ctx.optionPath(name)`, the setting it concerns, so that the app can lead the user to it. The model of local clocks in epochs uses it to ask for dated tips.

**The data.** `ctx.data` has the number of taxa, whether every tip is dated, and the range of dates. Modules do not see sequences.

**Other sections.** Besides top-level blocks, a module can add to the blocks the pipeline builds: `prior` and `likelihood` (a coalescent likelihood goes in `prior`), `screenLog`, `fileLog`, `fileLogLikelihoods` and `treeLog`. A site heterogeneity module adds children to its `<siteModel>` with the `siteModel` section.

**Rate heterogeneity among sites.** A module in the `siteHeterogeneity` slot contributes the children of the site model in its `siteModel` section, as `gamma.module.ts` does with `<gammaShape>`. If its model is a site model element of its own and not a child of `<siteModel>`, it also defines `siteModel(ctx)`, which returns the name of that element and its attributes; the pipeline gives the element the site model's id, the substitution model and the relative rate, and then the module's children. `freerates.module.ts` does this for `<freeRateSiteRateModel>`. Parameters that must be moved together need operators of their own: declare those, and no operators on the parameters singly.

**Trait models.** A module in the `trait` slot declares the `traitType` it handles, `discrete` or `continuous`, and reads `ctx.trait` for the trait's name, dimension and states. The values are already on the taxa as `<attr name=...>`. It writes its model in the `traitModel` section, which comes after the tree likelihoods of the sequence data. `packages/modules/src/trait/` has the two built-in ones.

**Variants.** A module whose model comes in a few kinds that someone would think of as models in their own right can name the `choice` option that tells them apart: `variants: 'structure'`. Wherever a model is chosen for the slot in the app, the module is then listed once for each choice of that option, by the label of the choice and not the module's own label, and the option is not asked for again among the model's settings. Nothing else changes: it is one module with one set of options, the choice is kept in the project as the value of the option, and it is set on the command line like any other (`--set models.trait-country.structure=asymmetric`). The built-in model of a discrete trait does this, so that its models are symmetric rates, asymmetric rates and rates predicted by a GLM. So does that of a continuous trait, whose models are what the values are: a latitude and a longitude, two coordinates on a plane, or any number of values.

**The values of a continuous trait.** A model that is of a set number of values says what they are with `traitValues(options)`, which gives them in order, each with a `key` and its name in English as `label`: `[{ key: 'latitude', label: 'Latitude' }, { key: 'longitude', label: 'Longitude' }]`. The app then asks for exactly those, by name, in place of a list of values that can be added to; a translation of a name has the key `values.<key>`. Values with the keys `latitude` and `longitude`, in that order, are a place, and the app draws them on a map; other named values are drawn as points on a plane, and any number of values two at a time. It depends on the options, so a module can have models of a set number of values and others of any number, for which it gives nothing. It only shapes what is asked for: `validate` should still report a trait with the wrong number of values (`ctx.trait.dimension`), which a project file or the command line can give it.

**Predictors.** A trait model that takes predictors of the rates between the states of a discrete trait, for a generalized linear model, declares an option of type `predictors`. The app draws it as a table of predictors that are read from files and can be renamed, left out, used as logarithms and standardized, and the value is kept with the project. The module does not read that value itself: `ctx.predictors(ctx.options.<name>)` gives the columns of the design matrix, one for each predictor that is in the model (two for a predictor with a value for each state, named `<predictor>_origin` and `<predictor>_destination`). Each column has a `name` that is fit for an XML id and `values`, a number for each rate in the order BEAST takes them: for the states in the order of `ctx.trait.states`, the rates from i to j with i < j row by row, then those from j to i. What is wrong with a predictor (it has no value for a state of the trait, or the logarithm of zero is asked for) is reported for the option without the module's help, and such a predictor has no column. `packages/modules/src/trait/discrete.module.ts` writes a `<glmSubstitutionModel>` from them.

**Hamiltonian Monte Carlo.** A module with gradient-based operators sets `supportsHmc: true` and returns them from `operators` when `ctx.operatorStrategy` is `'hmc'`. `ctx.priorRef(name)` gives a reference to a parameter's prior for use in a gradient, whatever prior the user has chosen. A clock whose operators need gradients of the sequence likelihood publishes the fact `usePreOrder: true`. `packages/modules/src/treePrior/skygrid.module.ts` and `clock/uncorrelated.module.ts` are examples.

**Versions.** `apiVersion` is the version of this API the module was written for, currently 1. BEAUtique refuses a module written for a version it does not support, with a message that says so. `minBeast` records the earliest BEAST X version that can run the module's XML.

## Checking your module

1. `beautique describe --module file.js --set models.<instance>.module=<id>` lists the module's settings with their paths, defaults and choices. Check that the labels read well on their own.
2. Generate with the alignment split by codon position (`--codon 12+3`) and check that every id of yours carries the prefix. A bare id shows up as a duplicate.
3. Run the file in BEAST with a short chain: `npm run beast -- file.xml`.
4. Load the module in the app and change each option, watching the XML preview.
