The **Set HTTP Cache Policy** operation sets how the ingredients below it use the cache of the browser when they download something.

- `default`: use the copy in the cache if it is fresh, otherwise ask for changes
- `no-store`: always download, and keep no copy
- `reload`: always download, and update the copy
- `no-cache`: ask for changes before using the copy
- `force-cache`: use the copy, even if it is old; download if there is none
- `only-if-cached`: refused by browsers for other sites, so it gives an error

Choose `no-cache` to have the last version of a file. Files on GitHub are also remembered for 5 minutes, unless the policy is `no-store`, `reload` or `no-cache`.

The input is forwarded as it is.

§§§§

#### Which ingredients

It applies to the ingredients below that use the web: **GitHub**, **List GitHub**, **npm**, **List npm**, **HackMD**... It does not apply to the downloads made by the code of a **Javascript** ingredient: there, use the option `cache` of `fetch`.

The policy lasts until another **Set HTTP Cache Policy**, or the end of the recipe. Each run starts with `default`.

#### Which policy

- You are changing a file on GitHub or HackMD, and want to see each change: `no-cache`.
- The files never change, and the recipe must be fast: `force-cache`.
- The data must not stay on the disk of the computer: `no-store`.

GitHub accepts a limited number of requests per hour: with `no-cache`, `reload` and `no-store`, each run of a **GitHub** ingredient is a request.

#### It is not the cache of the recipe

ASP Chef also keeps the output of the ingredients: if nothing changes above **GitHub**, it does not run again, whatever the policy is. Add **Invalidate Cache**, **Timer** or **Keybinding** above it to run it again.
