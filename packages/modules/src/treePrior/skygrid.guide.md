The effective population size is free to change through time, with no formula for how. Time is divided into the epochs of a timeline and the population has a size in each: constant within an epoch, changing at the transitions. Further back than the last transition, the size is that of the oldest epoch.

Left to themselves, the sizes would be poorly estimated wherever an epoch holds few coalescences. So they are smoothed: the difference between the log sizes of neighbouring epochs has a normal prior,

$$
\ln N_{i+1} - \ln N_i \sim \mathcal{N}\!\left(0,\ 1/\tau\right)
$$

with a precision $\tau$ that is estimated. A large $\tau$ gives a smooth trajectory; a small one lets the size jump.

The timeline matters. Its last transition should be about as old as the root of the tree is expected to be, since the model has a single size for all time before it. More epochs give a finer picture, and more to estimate.

The sizes are logged as natural logarithms (`skygrid.logPopSize`), most recent epoch first.
