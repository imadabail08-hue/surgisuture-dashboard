# Caméra téléphone et vision en direct

Depuis le dossier `surgisuture-dashboard`, lancez le tableau de bord comme auparavant (`npm run dev`, ou `start-dev.ps1` si votre passerelle est configurée). Ouvrez l’adresse locale indiquée par Vite dans le navigateur du PC.

1. Dans la scène, ouvrez **Vision IA**, puis **Ouvrir la caméra et les résultats**.
2. Sous **Connecter téléphone**, scannez avec le téléphone le QR code affiché dans le tableau de bord et ouvrez le lien. Le PC et le téléphone peuvent être sur des réseaux différents.
3. Sur le téléphone, appuyez sur **Start camera** et autorisez l’accès à la caméra. Dans la scène du PC, cliquez sur **Voir les résultats**.
4. La fenêtre **Vision IA** affiche l’image et les coordonnées en direct, même si la fenêtre de connexion est fermée. Dans **Décision**, cliquez sur **Figer une image en direct**, puis choisissez une paire. Vous pouvez également figer une image depuis la fenêtre du flux.

Les coordonnées sont des pixels de l’image, avec l’origine en haut à gauche. Les points sont des propositions du modèle ; aucun mouvement ou autorisation du robot n’est transmis par cette sélection. Pour une nouvelle image, retournez au flux et figez-la à nouveau.

La connexion dépend du DGX, de son service SurgiSuture et de Tailscale Funnel. La vue partagée correspond à une seule session active : ouvrir une autre session de connexion remplace celle précédemment partagée. Les liens de connexion donnent accès aux images ; ne les partagez qu’avec les personnes autorisées.

L’écran horizontal dans la scène est rempli par un recadrage centré des images verticales. La fenêtre de résultats et l’image figée conservent l’image entière.
