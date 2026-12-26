The rate depends on when, and not on where in the tree: all lineages alive in the same epoch of the timeline evolve at the same rate, and the rate changes at each transition. There is a rate to estimate for each epoch.

A branch that lies within one epoch has that epoch's rate. A branch that crosses transitions has the average of the rates of the epochs it passes through, each weighted by the time the branch spends in it:

$$
r_b = \frac{1}{t_b} \sum_e r_e\,t_{b,e}
$$

where $t_{b,e}$ is the time that branch $b$ spends in epoch $e$ and $t_b$ is the duration of the branch.

The epochs are those of a timeline made in [Timelines](step:timelines). The transitions are fixed times, so the tips need to be dated.
