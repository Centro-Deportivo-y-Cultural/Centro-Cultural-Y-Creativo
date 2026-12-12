# Centro Cultural y Creativo

## Descripción del proyecto

Centro Cultural y Creativo es un sistema web de gestión diseñado para administrar un espacio que integra una librería, una cafetería y actividades culturales.

La plataforma permite organizar libros, ventas, productos de cafetería, pedidos, talleres, inscripciones y pagos desde un mismo sistema.

## Módulos del sistema

El proyecto cuenta con siete módulos principales:

1. **Gestión de libros:** permite registrar y administrar libros, autores, géneros, precios y stock.
2. **Ventas de librería:** permite registrar las ventas y actualizar las existencias de libros.
3. **Stock de cafetería:** permite administrar los productos, categorías, precios y cantidades disponibles.
4. **Pedidos de cafetería:** permite registrar pedidos y actualizar el stock de productos.
5. **Gestión de talleres:** permite administrar los talleres y sus cupos.
6. **Inscripciones:** permite registrar participantes y controlar la disponibilidad de los talleres.
7. **Gestión de pagos:** permite registrar pagos, consultar importes y controlar estados pendientes o pagados.

## Tecnologías utilizadas

- HTML5: estructura de la interfaz.
- CSS3: diseño y estilos visuales.
- JavaScript: funcionalidades e interacciones.
- Node.js: entorno de ejecución.
- Express: desarrollo del servidor y API.
- SQLite: almacenamiento de información.

## Estructura del proyecto

```text
Centro-Cultura-Y-Creativo/
├── public/
│   ├── index.html
│   ├── estilos.css
│   └── app.js
├── database.js
├── server.js
├── package.json
└── package-lock.json
```

## Instalación y ejecución

1. Descargar o clonar el repositorio.
2. Abrir la carpeta del proyecto en Visual Studio Code.
3. Abrir una terminal.
4. Instalar las dependencias:

```bash
npm install
```

5. Iniciar el servidor:

```bash
npm run dev
```

6. Abrir el navegador en:

http://localhost:3001

## Base de datos

El sistema utiliza SQLite para almacenar los registros, los movimientos de stock y la información de los pagos.

## Funcionalidades principales

- Alta, modificación y eliminación de registros.
- Control de stock de libros y cafetería.
- Registro de ventas y pedidos.
- Control de cupos e inscripciones a talleres.
- Registro y seguimiento de pagos.
- Alertas de stock bajo.
- Historial de movimientos de stock.
## Autor

Proyecto académico individual desarrollado para la materia correspondiente.
