This is where the BEAST XML file is written. Anything that stops it from being written is listed, each with a link to the panel where it can be put right. Warnings do not stop the file from being written, but should be read.

The table lists every parameter that has a prior, as a last look at what the analysis assumes. Priors are changed in [Priors](step:priors).

The file is run with BEAST X, from its application or from the command line:

```
beast analysis.xml
```

BEAST writes its log, trees and other files, named after the analysis. The design itself is kept by **Save project**, in the bar at the top: the XML file can be run but, loaded again, gives back only its data and the models that are recognised.

When publishing results, cite BEAST X (doi:10.1038/s41592-025-02751-x) and the papers of the models used; the Guide lists them with each model.
