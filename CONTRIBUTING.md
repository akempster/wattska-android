# Contributing

The [contributing guide in Wattska's main repository](https://github.com/akempster/wattska/blob/main/CONTRIBUTING.md) applies here too, including its rules on using AI and the [contributor agreement](https://github.com/akempster/wattska/blob/main/CLA.md): say in your pull request that you agree to it.

What's different here:
- **Report problems and ideas** in the [main repository's issues](https://github.com/akempster/wattska/issues/new/choose), so they're all in one place.
- **Branch from `main`.** This app changes rarely, so it has no `develop`.
- **Most of what you see in the app isn't here.** It's the web client, in the main repository. Only the Bluetooth, the server address and the phone's temperature are native.
- **Test on a real phone,** and say which one and which Android version. There are no automatic tests.
- **After adding a library,** add it to [www/licences.txt](www/licences.txt), which ships in the app.
