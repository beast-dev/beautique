A change between the two purines (A and G) or between the two pyrimidines (C and T) is a *transition*; a change between a purine and a pyrimidine is a *transversion*. Transitions are usually the more frequent. HKY has one parameter for that, $\kappa$, the rate of transitions relative to transversions, and lets the four bases have different frequencies $\pi$. The rate of change from base $i$ to base $j$ is

$$
q_{ij} \propto \begin{cases} \kappa\,\pi_j & \text{for a transition} \\ \pi_j & \text{for a transversion} \end{cases}
$$

With $\kappa = 1$ every change is equally likely, apart from the effect of the frequencies. Values above 1 are usual.

HKY is a good first choice: it captures the largest departure from equal rates with a single parameter, which even a small dataset can estimate.
