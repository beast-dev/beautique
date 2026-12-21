A timeline divides time into epochs. Models whose parameters change through time take their epochs from one: the population size of a Bayesian skygrid, the rates of a birth-death-sampling model in epochs, the rates of local clocks in epochs. Several models can use the same timeline, and then they change at the same times.

The epochs are separated by *transitions*. Epoch 1 is the most recent, running back from the present to the first transition; the oldest epoch begins at the last transition and has no end. A timeline with $k$ epochs therefore has $k - 1$ transitions.

A timeline is given in one of three ways:

- as **epochs of equal duration**, by their number and how long each lasts;
- by the **dates** of its transitions;
- by the **times** of its transitions before the present.

The present is the date of the most recent sample, or the origin if one is set in [Tip dates](step:dates). A transition later than the most recent tip is where there is no tree, and is left out of the analysis.
