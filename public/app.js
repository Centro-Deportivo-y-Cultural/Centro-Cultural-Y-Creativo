const API = "/api";

const configuracion = {
    libros: {
        titulo: "Gestión de libros",
        descripcion: "Administración del catálogo y existencias de libros.",
        campos: [
            { nombre: "nombre", etiqueta: "Nombre del libro", requerido: true },
            { nombre: "autor", etiqueta: "Autor", requerido: true },
            { nombre: "genero", etiqueta: "Género" },
            { nombre: "precio", etiqueta: "Precio", tipo: "number", requerido: true },
            { nombre: "stock", etiqueta: "Cantidad disponible", tipo: "number", requerido: true, entero: true }
        ]
    },

    ventas: {
        titulo: "Ventas de librería",
        descripcion: "Registro y administración de ventas. Cada venta descuenta libros del stock.",
        campos: [
            { nombre: "cliente", etiqueta: "Nombre del cliente", requerido: true },
            { nombre: "libro", etiqueta: "Libro vendido", tipo: "producto-libro", requerido: true },
            { nombre: "cantidad", etiqueta: "Cantidad", tipo: "number", requerido: true, entero: true },
            { nombre: "precio", etiqueta: "Precio unitario", tipo: "number", requerido: true },
            { nombre: "fecha", etiqueta: "Fecha de venta", tipo: "date" }
        ]
    },

    "stock-cafeteria": {
        titulo: "Stock de cafetería",
        descripcion: "Control de productos y cantidades disponibles.",
        campos: [
            { nombre: "nombre", etiqueta: "Nombre del producto", requerido: true },
            { nombre: "categoria", etiqueta: "Categoría" },
            { nombre: "precio", etiqueta: "Precio", tipo: "number", requerido: true },
            { nombre: "stock", etiqueta: "Cantidad disponible", tipo: "number", requerido: true, entero: true }
        ]
    },

    pedidos: {
        titulo: "Pedidos de cafetería",
        descripcion: "Administración de pedidos. Los pedidos no cancelados descuentan stock.",
        campos: [
            { nombre: "cliente", etiqueta: "Nombre del cliente", requerido: true },
            { nombre: "producto", etiqueta: "Producto solicitado", tipo: "producto-cafe", requerido: true },
            { nombre: "cantidad", etiqueta: "Cantidad", tipo: "number", requerido: true, entero: true },
            { nombre: "total", etiqueta: "Importe total", tipo: "number", requerido: true },
            {
                nombre: "estado",
                etiqueta: "Estado del pedido",
                tipo: "select",
                opciones: ["Pendiente", "En preparación", "Entregado", "Cancelado"]
            }
        ]
    },

    talleres: {
        titulo: "Gestión de talleres",
        descripcion: "Organización de actividades culturales y creativas.",
        campos: [
            { nombre: "nombre", etiqueta: "Nombre del taller", requerido: true },
            { nombre: "descripcion", etiqueta: "Descripción", tipo: "textarea" },
            { nombre: "fecha", etiqueta: "Fecha", tipo: "date", requerido: true },
            { nombre: "horario", etiqueta: "Horario" },
            { nombre: "cupo", etiqueta: "Cantidad de participantes", tipo: "number", requerido: true, entero: true },
            { nombre: "precio", etiqueta: "Precio de inscripción", tipo: "number", requerido: true }
        ]
    },

    inscripciones: {
        titulo: "Inscripciones",
        descripcion: "Registro de participantes y control de cupos de talleres.",
        campos: [
            { nombre: "participante", etiqueta: "Nombre del participante", requerido: true },
            { nombre: "email", etiqueta: "Correo electrónico", tipo: "email", requerido: true },
            { nombre: "telefono", etiqueta: "Teléfono" },
            { nombre: "taller", etiqueta: "Taller", tipo: "taller", requerido: true },
            {
                nombre: "estado",
                etiqueta: "Estado de inscripción",
                tipo: "select",
                opciones: ["Inscripto", "Pendiente", "Cancelado"]
            }
        ]
    },

    pagos: {
        titulo: "Gestión de pagos",
        descripcion: "Administración de cobros y pagos pendientes.",
        campos: [
            { nombre: "concepto", etiqueta: "Concepto del pago", requerido: true },
            {
                nombre: "modulo",
                etiqueta: "Módulo relacionado",
                tipo: "select",
                opciones: ["libros", "ventas", "stock-cafeteria", "pedidos", "talleres", "inscripciones"]
            },
            { nombre: "monto", etiqueta: "Importe", tipo: "number", requerido: true },
            {
                nombre: "metodo",
                etiqueta: "Método de pago",
                tipo: "select",
                opciones: ["Efectivo", "Transferencia", "Tarjeta"]
            }
        ]
    }
};

let moduloActual = "libros";
let registrosActuales = [];
let registroEditando = null;

const elemento = id => document.getElementById(id);

function escapar(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[caracter]);
}

async function solicitar(url, opciones = {}) {
    const respuesta = await fetch(url, {
        ...opciones,
        headers: {
            "Content-Type": "application/json",
            ...(opciones.headers || {})
        }
    });

    const texto = await respuesta.text();
    let datos = {};

    try {
        datos = texto ? JSON.parse(texto) : {};
    } catch {
        datos = { mensaje: texto };
    }

    if (!respuesta.ok) {
        throw new Error(
            datos.error || datos.mensaje || "No se pudo completar la operación."
        );
    }

    return datos;
}

function obtenerLista(respuesta) {
    if (Array.isArray(respuesta)) return respuesta;
    if (Array.isArray(respuesta.registros)) return respuesta.registros;
    if (Array.isArray(respuesta.datos)) return respuesta.datos;
    return [];
}

function normalizarRegistro(registro) {
    if (!registro) return {};

    let datos = registro.datos;

    if (typeof datos === "string") {
        try {
            datos = JSON.parse(datos);
        } catch {
            datos = {};
        }
    }

    return {
        ...registro,
        ...(datos && typeof datos === "object" ? datos : {})
    };
}

// ==========================================
// CONEXIÓN
// ==========================================

async function comprobarServidor() {
    try {
        const datos = await solicitar(API);

        elemento("estadoServidor").textContent =
            datos.mensaje || "Servidor conectado correctamente";

        elemento("estadoServidor").style.color = "#65e5a3";
    } catch (error) {
        elemento("estadoServidor").textContent = "Error de conexión";
        elemento("estadoServidor").style.color = "#ffaaaa";
    }
}

// ==========================================
// ESTADÍSTICAS
// ==========================================

async function cargarEstadisticas() {
    try {
        const datos = await solicitar(`${API}/estadisticas`);
        const modulos = datos.modulos || {};

        elemento("totalLibros").textContent = modulos.libros ?? 0;
        elemento("totalCafe").textContent = modulos["stock-cafeteria"] ?? 0;
        elemento("totalTalleres").textContent = modulos.talleres ?? 0;

        elemento("totalIngresos").textContent =
            "$" + Number(datos.ingresos || 0).toLocaleString("es-AR");

        elemento("totalPendientes").textContent =
            datos.pagosPendientes ?? 0;
    } catch (error) {
        console.error("Error al cargar estadísticas:", error);
    }
}

// ==========================================
// ALERTAS
// ==========================================

async function cargarAlertas() {
    const contenedor = elemento("listaAlertas");

    try {
        const alertas = obtenerLista(
            await solicitar(`${API}/alertas`)
        );

        if (alertas.length === 0) {
            contenedor.innerHTML =
                '<p class="mensaje-vacio">No hay alertas de stock. Todo está en orden.</p>';
            return;
        }

        contenedor.innerHTML = alertas.map(alerta => `
            <div class="alerta-stock">
                ⚠️ <strong>${escapar(alerta.nombre || alerta.producto)}</strong>
                — Stock disponible: ${escapar(alerta.stock)}
                (${escapar(alerta.modulo)})
            </div>
        `).join("");
    } catch (error) {
        contenedor.innerHTML =
            '<p class="mensaje-vacio">No se pudieron cargar las alertas.</p>';
    }
}

// ==========================================
// MOVIMIENTOS DE STOCK
// ==========================================

async function cargarMovimientos() {
    const cuerpo = elemento("cuerpoMovimientos");

    try {
        const movimientos = obtenerLista(
            await solicitar(`${API}/movimientos-stock`)
        );

        if (movimientos.length === 0) {
            cuerpo.innerHTML = `
                <tr>
                    <td colspan="6" class="mensaje-vacio">
                        Todavía no hay movimientos registrados.
                    </td>
                </tr>
            `;
            return;
        }

        cuerpo.innerHTML = movimientos.map(movimiento => `
            <tr>
                <td>${escapar(movimiento.producto)}</td>
                <td>${escapar(movimiento.modulo)}</td>
                <td>${escapar(movimiento.tipo)}</td>
                <td>${escapar(movimiento.cantidad)}</td>
                <td>${escapar(movimiento.detalle || "-")}</td>
                <td>${escapar(movimiento.fecha || "-")}</td>
            </tr>
        `).join("");
    } catch (error) {
        cuerpo.innerHTML = `
            <tr>
                <td colspan="6" class="mensaje-vacio">
                    No se pudieron cargar los movimientos.
                </td>
            </tr>
        `;
    }
}

// ==========================================
// CAMBIAR DE MÓDULO
// ==========================================

function seleccionarModulo(modulo) {
    if (!configuracion[modulo]) return;

    moduloActual = modulo;
    registroEditando = null;

    document.querySelectorAll(".tarjeta-modulo").forEach(boton => {
        boton.classList.toggle(
            "activo",
            boton.dataset.modulo === modulo
        );
    });

    elemento("tituloModulo").textContent = configuracion[modulo].titulo;
    elemento("descripcionModulo").textContent = configuracion[modulo].descripcion;

    elemento("tituloFormulario").textContent = "Agregar nuevo registro";
    elemento("btnGuardar").textContent = "Guardar registro";
    elemento("btnCancelar").hidden = true;

    generarFormulario();
    cargarRegistros();
}

// ==========================================
// GENERAR FORMULARIOS
// ==========================================

function generarFormulario() {
    const contenedor = elemento("camposFormulario");
    const campos = configuracion[moduloActual].campos;

    contenedor.innerHTML = campos.map(campo => {
        const requerido = campo.requerido ? "required" : "";
        const tipo = campo.tipo || "text";

        if (tipo === "select") {
            return `
                <div class="campo">
                    <label for="${campo.nombre}">${escapar(campo.etiqueta)}</label>
                    <select id="${campo.nombre}" name="${campo.nombre}" ${requerido}>
                        <option value="">Seleccionar...</option>
                        ${campo.opciones.map(opcion => `
                            <option value="${escapar(opcion)}">${escapar(opcion)}</option>
                        `).join("")}
                    </select>
                </div>
            `;
        }

        if (tipo === "textarea") {
            return `
                <div class="campo">
                    <label for="${campo.nombre}">${escapar(campo.etiqueta)}</label>
                    <textarea id="${campo.nombre}" name="${campo.nombre}" ${requerido}></textarea>
                </div>
            `;
        }

        if (tipo === "producto-libro" || tipo === "producto-cafe" || tipo === "taller") {
            return `
                <div class="campo">
                    <label for="${campo.nombre}">${escapar(campo.etiqueta)}</label>
                    <select id="${campo.nombre}" name="${campo.nombre}" ${requerido}>
                        <option value="">Cargando opciones...</option>
                    </select>
                </div>
            `;
        }

        return `
            <div class="campo">
                <label for="${campo.nombre}">${escapar(campo.etiqueta)}</label>
                <input
                    type="${tipo}"
                    id="${campo.nombre}"
                    name="${campo.nombre}"
                    ${tipo === "number" ? `min="${campo.entero ? 0 : 0}" step="${campo.entero ? 1 : "any"}"` : ""}
                    ${requerido}
                >
            </div>
        `;
    }).join("");

    cargarOpcionesFormulario();
}

async function cargarOpcionesFormulario() {
    const campos = configuracion[moduloActual].campos;

    for (const campo of campos) {
        let modulo = null;

        if (campo.tipo === "producto-libro") modulo = "libros";
        if (campo.tipo === "producto-cafe") modulo = "stock-cafeteria";
        if (campo.tipo === "taller") modulo = "talleres";

        if (!modulo) continue;

        const select = elemento(campo.nombre);

        if (!select) continue;

        try {
            const registros = obtenerLista(
                await solicitar(`${API}/${modulo}`)
            ).map(normalizarRegistro);

            const valorAnterior = select.value;

            select.innerHTML = '<option value="">Seleccionar...</option>';

            registros.forEach(registro => {
                const nombre = registro.nombre;

                if (!nombre) return;

                const opcion = document.createElement("option");
                opcion.value = nombre;
                opcion.textContent = nombre;
                select.appendChild(opcion);
            });

            if (valorAnterior) select.value = valorAnterior;

            if (registros.length === 0) {
                select.innerHTML = '<option value="">Primero registrá un elemento</option>';
            }
        } catch (error) {
            select.innerHTML = '<option value="">No se pudieron cargar las opciones</option>';
        }
    }
}

// ==========================================
// CARGAR REGISTROS
// ==========================================

async function cargarRegistros() {
    const cuerpo = elemento("cuerpoTabla");

    try {
        const respuesta = await solicitar(`${API}/${moduloActual}`);

        registrosActuales = obtenerLista(respuesta).map(normalizarRegistro);

        generarEncabezadoTabla();
        mostrarRegistros();
    } catch (error) {
        console.error(error);

        cuerpo.innerHTML = `
            <tr>
                <td colspan="10" class="mensaje-vacio">
                    Error al cargar los registros: ${escapar(error.message)}
                </td>
            </tr>
        `;
    }
}

function generarEncabezadoTabla() {
    const campos = configuracion[moduloActual].campos;

    elemento("encabezadoTabla").innerHTML = `
        <tr>
            ${campos.map(campo => `
                <th>${escapar(campo.etiqueta)}</th>
            `).join("")}
            <th>Acciones</th>
        </tr>
    `;
}

// ==========================================
// MOSTRAR REGISTROS
// ==========================================

function mostrarRegistros() {
    const cuerpo = elemento("cuerpoTabla");
    const campos = configuracion[moduloActual].campos;

    elemento("cantidadRegistros").textContent =
        `${registrosActuales.length} registros`;

    if (registrosActuales.length === 0) {
        cuerpo.innerHTML = `
            <tr>
                <td colspan="${campos.length + 1}" class="mensaje-vacio">
                    No hay registros todavía. Podés agregar el primero usando el formulario.
                </td>
            </tr>
        `;
        return;
    }

    cuerpo.innerHTML = registrosActuales.map(registro => {
        const celdas = campos.map(campo => {
            let valor = registro[campo.nombre] ?? "-";

            if (campo.nombre === "precio" || campo.nombre === "total" || campo.nombre === "monto") {
                if (valor !== "-") {
                    valor = "$" + Number(valor).toLocaleString("es-AR");
                }
            }

            if (campo.nombre === "estado" && moduloActual === "pagos") {
                const clase = valor === "Pagado" ? "estado-pagado" : "estado-pendiente";
                return `<td class="${clase}">${escapar(valor)}</td>`;
            }

            return `<td>${escapar(valor)}</td>`;
        }).join("");

        let acciones;

        if (moduloActual === "pagos") {
            const nuevoEstado = registro.estado === "Pagado" ? "Pendiente" : "Pagado";

            acciones = `
                <button class="boton-editar"
                    onclick="cambiarEstadoPago(${Number(registro.id)}, '${nuevoEstado}')">
                    ${registro.estado === "Pagado" ? "Marcar pendiente" : "Marcar pagado"}
                </button>
            `;
        } else {
            acciones = `
                <button class="boton-editar" onclick="editarRegistro(${Number(registro.id)})">
                    Editar
                </button>
            `;
        }

        return `
            <tr>
                ${celdas}
                <td>
                    <div class="acciones-tabla">
                        ${acciones}
                        <button class="boton-eliminar"
                            onclick="eliminarRegistro(${Number(registro.id)})">
                            Eliminar
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

// ==========================================
// GUARDAR REGISTRO
// ==========================================

async function guardarRegistro(evento) {
    evento.preventDefault();

    const formulario = elemento("formularioModulo");
    const datosFormulario = new FormData(formulario);
    const datos = {};

    for (const campo of configuracion[moduloActual].campos) {
        const valor = datosFormulario.get(campo.nombre);

        if (valor !== null && valor !== "") {
            datos[campo.nombre] =
                campo.tipo === "number" ? Number(valor) : valor;
        }
    }

    const estabaEditando = registroEditando !== null;

    try {
        elemento("btnGuardar").disabled = true;

        if (moduloActual === "pagos") {
            await solicitar(`${API}/pagos`, {
                method: "POST",
                body: JSON.stringify(datos)
            });
        } else if (estabaEditando) {
            await solicitar(`${API}/${moduloActual}/${registroEditando}`, {
                method: "PUT",
                body: JSON.stringify(datos)
            });
        } else {
            await solicitar(`${API}/${moduloActual}`, {
                method: "POST",
                body: JSON.stringify(datos)
            });
        }

        alert(estabaEditando
            ? "Registro actualizado correctamente."
            : "Registro guardado correctamente."
        );

        limpiarFormulario();
        await actualizarTodo();
    } catch (error) {
        alert("No se pudo guardar: " + error.message);
    } finally {
        elemento("btnGuardar").disabled = false;
    }
}

// ==========================================
// EDITAR REGISTRO
// ==========================================

async function editarRegistro(id) {
    if (moduloActual === "pagos") return;

    const registro = registrosActuales.find(
        item => Number(item.id) === Number(id)
    );

    if (!registro) return;

    registroEditando = id;

    await cargarOpcionesFormulario();

    for (const campo of configuracion[moduloActual].campos) {
        const input = elemento(campo.nombre);

        if (input) {
            input.value = registro[campo.nombre] ?? "";
        }
    }

    elemento("tituloFormulario").textContent = "Editar registro";
    elemento("btnGuardar").textContent = "Guardar cambios";
    elemento("btnCancelar").hidden = false;

    elemento("formularioModulo").scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

// ==========================================
// LIMPIAR FORMULARIO
// ==========================================

function limpiarFormulario() {
    elemento("formularioModulo").reset();

    registroEditando = null;

    elemento("tituloFormulario").textContent = "Agregar nuevo registro";
    elemento("btnGuardar").textContent = "Guardar registro";
    elemento("btnCancelar").hidden = true;
}

// ==========================================
// ELIMINAR REGISTRO
// ==========================================

async function eliminarRegistro(id) {
    const confirmar = confirm(
        "¿Estás seguro de que querés eliminar este registro?"
    );

    if (!confirmar) return;

    try {
        const endpoint = moduloActual === "pagos"
            ? `${API}/pagos/${id}`
            : `${API}/${moduloActual}/${id}`;

        await solicitar(endpoint, { method: "DELETE" });

        alert("Registro eliminado correctamente.");

        limpiarFormulario();
        await actualizarTodo();
    } catch (error) {
        alert("No se pudo eliminar: " + error.message);
    }
}

// ==========================================
// PAGOS
// ==========================================

async function cambiarEstadoPago(id, estado) {
    try {
        await solicitar(`${API}/pagos/${id}`, {
            method: "PUT",
            body: JSON.stringify({ estado })
        });

        alert("Estado del pago actualizado correctamente.");

        await actualizarTodo();
    } catch (error) {
        alert("No se pudo actualizar el pago: " + error.message);
    }
}

// ==========================================
// MOVIMIENTOS MANUALES DE STOCK
// ==========================================

async function cargarProductosStock() {
    const modulo = elemento("stockModulo").value;
    const select = elemento("stockProducto");

    try {
        const registros = obtenerLista(
            await solicitar(`${API}/${modulo}`)
        ).map(normalizarRegistro);

        select.innerHTML = '<option value="">Seleccionar producto...</option>';

        registros.forEach(registro => {
            const opcion = document.createElement("option");

            opcion.value = registro.id;
            opcion.textContent = `${registro.nombre} (Stock: ${registro.stock})`;

            select.appendChild(opcion);
        });

        if (registros.length === 0) {
            select.innerHTML = '<option value="">No hay productos registrados</option>';
        }
    } catch (error) {
        select.innerHTML = '<option value="">Error al cargar productos</option>';
    }
}

async function registrarMovimientoManual(evento) {
    evento.preventDefault();

    const modulo = elemento("stockModulo").value;
    const id = elemento("stockProducto").value;
    const tipo = elemento("stockTipo").value;
    const cantidad = Number(elemento("stockCantidad").value);
    const detalle = elemento("stockDetalle").value;

    if (!id) {
        alert("Seleccioná un producto.");
        return;
    }

    try {
        await solicitar(`${API}/stock/${modulo}/${id}`, {
            method: "POST",
            body: JSON.stringify({
                tipo,
                cantidad,
                detalle
            })
        });

        alert("Movimiento de stock registrado correctamente.");

        elemento("formularioStock").reset();

        await Promise.all([
            cargarProductosStock(),
            cargarMovimientos(),
            cargarAlertas(),
            cargarEstadisticas(),
            cargarRegistros()
        ]);
    } catch (error) {
        alert("No se pudo registrar el movimiento: " + error.message);
    }
}

// ==========================================
// ACTUALIZAR TODO
// ==========================================

async function actualizarTodo() {
    await Promise.all([
        cargarEstadisticas(),
        cargarAlertas(),
        cargarMovimientos(),
        cargarRegistros(),
        cargarProductosStock()
    ]);
}

// ==========================================
// EVENTOS
// ==========================================

document.querySelectorAll(".tarjeta-modulo").forEach(boton => {
    boton.addEventListener("click", () => {
        seleccionarModulo(boton.dataset.modulo);
    });
});

elemento("formularioModulo").addEventListener(
    "submit",
    guardarRegistro
);

elemento("btnCancelar").addEventListener(
    "click",
    limpiarFormulario
);

elemento("btnActualizar").addEventListener(
    "click",
    actualizarTodo
);

elemento("stockModulo").addEventListener(
    "change",
    cargarProductosStock
);

elemento("formularioStock").addEventListener(
    "submit",
    registrarMovimientoManual
);

// ==========================================
// INICIAR SISTEMA
// ==========================================

async function iniciarSistema() {
    await comprobarServidor();

    generarFormulario();
    await actualizarTodo();

    seleccionarModulo("libros");
}

iniciarSistema();