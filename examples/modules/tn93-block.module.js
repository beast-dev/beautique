// An example of a block: a ready-made part of an analysis that is offered in the Project step of BEAUtique,
// with the built-in blocks of its category. This one sets the substitution model of every partition to
// TN93, the model of tn93.module.js, which must be loaded as well.
//
// A block changes the document in place (apply), and says whether the document is as it leaves it (isOn):
// nothing else records that a block is "in". See docs/writing-modules.md.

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
  translations: {
    fr: { description: 'Deux taux de transition et un de transversion, pour chaque partition.' },
  },
};
