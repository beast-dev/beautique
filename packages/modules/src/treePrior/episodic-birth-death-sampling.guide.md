A birth-death process with sampling whose rates change through time. Each lineage gives rise to a new one at a rate $\lambda$ (a transmission), ends at a rate $\mu$ (becoming uninfectious) and is sampled at a rate $\psi$, per lineage per year. Each rate has a value in every epoch of a timeline, constant within the epoch and changing at the transitions. With no timeline the rates are constant.

The effective reproductive number of each epoch is logged (`ebds.Re`):

$$
R_e = \frac{\lambda}{\mu + r\,\psi}
$$

where $r$ is the probability that a lineage is removed when it is sampled. An epoch with $R_e$ above 1 is one in which the epidemic was growing.

The time of the origin of the process is estimated too, and must be older than the root of the tree.

A tree does not by itself tell the three rates apart, so their priors carry weight. They are worth setting, in [Priors](step:priors), from what is known of the infection: the death rate from how long a person is infectious, for one.
