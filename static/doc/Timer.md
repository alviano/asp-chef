The **Timer** operation runs the recipe again from this ingredient at regular intervals (every 5 seconds by default), and adds the current time to each model.

The time is a fact `__timer__(HOURS, MINUTES, SECONDS)`; if **Output predicate** is empty, no fact is added. The three sliders set seconds, minutes and hours of the interval (1 second or more).

It can be used to load data again and again, for example with **HackMD** below.

**Attention!** A skipped **Timer** still runs the recipe: click **Active** to stop it, *before* you skip the ingredient.

[Open an example](/example/Timer)

§§§§

#### How it works

An ingredient is usually computed again only if something changes in it or above it. At each interval, **Timer** and all the ingredients below it are computed again. The ingredients above are not: put **Timer** just above what must be updated.
If the recipe takes longer than the interval, some of the runs are left out.

#### The fact

```asp
__timer__(14, 30, 5).
```
It is the local time of your computer, with hours from 0 to 23. A program below can use it:
```asp
afternoon :- __timer__(H, _, _), 12 <= H, H < 18.
```

#### Example: data that change on the web

1. **Set HTTP Cache Policy** with `no-cache`;
2. **Timer**, every 30 seconds;
3. **GitHub**, with the URL of the file;
4. **Chart.js**, to show the data.

Without the first ingredient, a file on GitHub is read again only after 5 minutes. Use long intervals: GitHub accepts a limited number of requests per hour.

#### Options

- **Output predicate** (default `__timer__`);
- **Active** (default on): if off, the recipe is not run again; the time is still added;
- the interval (default 5 seconds).

To run the recipe again when you press a key, use **Keybinding**. Where a recipe runs once, as from the command line, **Timer** only adds the time.
