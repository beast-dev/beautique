/**
 * Example of a translation file: German text for a module written by someone
 * else, here the JC69 example module. It is loaded like a module, after the
 * module it translates:
 *
 *   beautique modules --module examples/modules/jc69.module.js \
 *       --module examples/modules/jc69.de.js --lang de
 *
 * For each language, the text of each module by its id. The keys are those of
 * a module's own `translations` (see docs/writing-modules.md).
 */
export default {
  translations: {
    de: {
      'substitution.jc69': {
        description: 'Alle Substitutionen sind gleich wahrscheinlich und die Basenfrequenzen sind gleich.',
      },
    },
  },
};
