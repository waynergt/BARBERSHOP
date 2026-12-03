# Cómo subir la versión segura

Esta versión cambia cómo entra el barbero al panel y quién puede leer las citas.
Sigue los pasos **en este orden** (la primera vez solamente).

## 1. Activar el inicio de sesión con correo (consola de Firebase)

1. Abre https://console.firebase.google.com → proyecto **jbarber-c136e**.
2. **Authentication → Sign-in method → Email/Password → Habilitar → Guardar.**
3. **Authentication → Users → Add user**:
   - En *Email* escribe el **usuario** seguido de `@jbarber.app`. Por ejemplo, para el usuario
     `josue` escribe `josue@jbarber.app` (ese correo no tiene que existir).
   - Pon una contraseña fuerte (mínimo 6 caracteres).
   - En la web, el barbero entra escribiendo solo `josue` y su contraseña.
   - Si se le olvida la contraseña: en esta misma lista, menú ⋮ del usuario → **Reset password**.
4. Copia el **User UID** que aparece en la lista (ej. `aB3dE...`).

## 2. Marcar esa cuenta como administrador

1. **Firestore Database → Iniciar colección** → ID de colección: `admins`.
2. ID del documento: **pega el UID** del paso anterior.
3. Agrega un campo cualquiera, por ejemplo `nombre` = `Josué` → Guardar.

> Solo las cuentas que estén en `admins` pueden ver las citas. Aunque alguien cree
> una cuenta por su lado, no verá nada.

## 3. Subir la web y las reglas

```bash
npm run build
firebase deploy --only hosting,firestore:rules
```

## 4. Abrir el panel una vez (¡inmediatamente después de subir!)

Entra a `/admin` con el usuario y la contraseña. Al abrirse, el panel copia las citas
que ya existían a la **agenda pública** (`agenda/{fecha}`), que es lo que ahora usa la
página de reservas para saber qué horas están ocupadas.

> Hasta que hagas este paso, la web no sabe qué horas ya estaban tomadas
> antes de la actualización. Hazlo apenas termine el deploy.

## Probar las reglas en tu compu (opcional)

Necesita Java 21 o más reciente (con Homebrew: `brew install openjdk@21` y luego
`export PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH`):

```bash
npm run test:reglas
```

Corre en un emulador local con un proyecto de prueba (`demo-jbarber`): no toca los datos reales.

## Ver el panel con datos de prueba (sin tocar los datos reales)

Con Java 21 en el PATH, en una terminal:

```bash
npm run emuladores
```

En otra terminal:

```bash
node scripts/datos-demo.mjs
npm run dev:emulador
```

Abre http://localhost:5174/admin y entra con el usuario **demo** (la contraseña está en
`scripts/datos-demo.mjs`). Todo lo que hagas ahí se borra al cerrar los emuladores.
