The **@DTDL/Register Azure Key** operation saves in your browser the credentials that **@DTDL/Instances** needs to read Azure Digital Twins.

Write **Tenant ID**, **Client ID** and **Client Secret** of an application registered in Azure, then press one of the buttons:

- **Enable for this session only**: they are in this tab of the browser, until you close it.
- **Enable and register permanently (Local Storage)**: they are kept, not encrypted, for the next visits. Use it only on your own computer.

The credentials are never in the recipe or in the models. They are sent only to `login.microsoftonline.com`, which gives a token for your instance.
The models in input are not changed.

§§§§

#### Get the credentials

The icon beside **Client Secret** opens these instructions, with more details:

1. Create an Azure Digital Twins instance, and take note of its host name for **@DTDL/Config**.
2. Register an application in Azure Active Directory (now Microsoft Entra ID), and copy its **Application (client) ID** and **Directory (tenant) ID**.
3. Create a client secret, and copy its **Value** at once: it is shown only one time.
4. On the Azure Digital Twins resource, give the application the role **Azure Digital Twins Data Reader** to read, or **Azure Digital Twins Data Owner** to change the twins too.

#### Where to put it

```text
@DTDL/Register Azure Key → @DTDL/Config → @DTDL/Instances
```

You need it once for each session, or once for each browser with the second button. You can also use it in a recipe of its own.

#### Notes

- There is one set of credentials: new ones replace the old ones. Those of the session are used before those in the local storage, which are used without asking you.
- The token stays in the memory of the page, and is asked again when it expires.
- *Azure AD token error*: the credentials are wrong, or the secret has expired. Create a new secret and register it again.
- *Azure DT query error (403)*: the application has no role on the instance (step 4).
- To remove the credentials from the local storage, delete the data of this site in the settings of the browser.
