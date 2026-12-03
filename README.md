# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. The home screen is in **src/app/index.tsx**, and this project uses [file-based routing](https://docs.expo.dev/router/introduction).

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
# mano_africa


# Banckend de l'application 
 - Etapes de déploiement du backend, pour ce MVP, on va aller sur un serveur gratuit cas de vercel 
 🎯 Étape 1 : Créer le projet Vercel pour le backend
Sur vercel.com, cliquez sur Add New Project.
# 1
Importez votre dépôt GitHub ralph123dev/mano_africa.

L'étape cruciale : dans la section Root Directory, cliquez sur Edit et sélectionnez le dossier backend. Vercel ne construira et ne déploiera que ce dossier.

Vercel devrait détecter automatiquement un projet Node.js. Laissez les commandes de build par défaut.

Ne déployez pas encore. Passez d'abord à la configuration des variables et de la base de données. 

# 2
⚙️ Étape 2 : Configurer les variables d'environnement
Dans les paramètres du projet Vercel (Settings → Environment Variables), ajoutez toutes les variables de votre fichier .env local. C'est indispensable car Vercel ne lit pas votre fichier .env (qui ne doit jamais être commité).

Variables à ajouter :

INFOBIP_BASE_URL

INFOBIP_API_KEY

INFOBIP_SENDER (mettez InfoSMS)

JWT_SECRET

OTP_TTL_SECONDS, OTP_MAX_ATTEMPTS, etc.

La chaîne de connexion à votre base de données (voir étape 3).

Point important : N'ajoutez pas PORT. Vercel ignore cette variable pour les fonctions serverless et gère le port automatiquement.

