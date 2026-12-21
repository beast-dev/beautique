These settings are of the run itself: how long the chain is, how often it is recorded, and what files BEAST writes.

The **chain length** is the number of states. How many are needed depends on the data and the models, and is found by running the analysis. A chain is long enough when the effective sample size (ESS) of every parameter of interest is large; 200 is the usual threshold. Tracer (doi:10.1093/sysbio/syy032) reads the log file and reports them.

**Logging** writes the parameters and the tree at regular intervals. States that are close together are nearly the same, so logging more often adds little: an interval that gives about 10,000 samples over the chain is a common choice.

BEAST writes a **log** file of the parameters, a **trees** file, and optionally an analysis of how the operators performed. A **checkpoint** is the state of the chain saved to a file, from which a run can be resumed or made longer.

Running the same analysis more than once, and comparing the runs, is the best check that the chain has converged.
