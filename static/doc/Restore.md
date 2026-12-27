The **Restore** operation restores some input stored in memory.

Choose the **Store** ingredient in the list: a new **Restore** starts with the last one above it. The **Store** must be above the **Restore**, and not skipped: otherwise an error is reported and nothing is restored.

The input of the ingredient can be dropped (the default) or echoed. In the latter case the cartesian product of the input and the restored content is produced in output (each output model is the union of an input model and a restored model).

§§§§

This operation retrieves models previously saved by a **Store** ingredient, enabling non-linear data flows and sophisticated model combinations.

#### Input Handling

You can control how the restored models interact with the current models in the pipeline:

*   **Add to the input** off: The current models are discarded and replaced entirely by the restored models.
*   **Add to the input** on: The operation computes the **Cartesian Product** of the current input models and the restored models. If you have 2 models in the current input and restore 3 models from memory, you will end up with 6 models in the output.

#### Usage Scenario: Multi-Stage Analysis

1.  **Store**: Save a set of "baseline" facts.
2.  **Logic Program A**: Process data to find one type of result.
3.  **Restore**: Choose the Store in the **Stored models** field, and retrieve the "baseline" facts with **Add to the input** enabled to combine the new results with the original facts for further analysis.

#### Quick buttons

Between two ingredients, the bookmark adds a **Store** and the arrow adds a **Restore** of the last **Store** above, with **Add to the input** active.
