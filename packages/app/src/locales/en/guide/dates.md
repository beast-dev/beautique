When sequences are sampled at different times, the times themselves are data. A sequence sampled later has had longer to change, so the differences among the samples say how fast the sequences evolve. With that rate, the tree is a tree in time: its branches have durations and its nodes have dates.

The date of each taxon is read from a field of its label or from a column of a metadata table. A date is a day (`2016-03-01`), a month (`2016-03`), a year (`2016`) or a decimal year (`2016.17`). The table below shows what was read for each taxon and how exactly it is dated.

With no dates, every tip is taken to be of the same time and nothing in the data says how fast the sequences evolve. The clock rate is then fixed unless it is asked to be estimated: at 1, which leaves the branches of the tree in substitutions per site, or at a rate known from elsewhere (see [Clock](step:clock)).

### Time scale and origin

The time scale is how times are written, here and in the BEAST file: as calendar dates, as decimal years, or as time before the present. The transitions of [timelines](step:timelines) are given in the same way.

The present is the date of the most recent sample, unless an origin is given to stand in its place.
