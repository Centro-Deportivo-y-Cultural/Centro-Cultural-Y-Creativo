const express = require("express");
const path = require("path");
const db = require("./database");

const app = express();
const PORT = 3001;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const MODULOS = [
    "libros",
    "ventas",
    "stock-cafeteria",
    "pedidos",
    "talleres",
    "inscripciones",
    "pagos"
];

// ==========================================
// FUNCIONES GENERALES
// ==========================================

function responderError(res, error, estado = 400) {
    console.error(error);

    return res.status(estado).json({
        error: error.message || "Ocurrió un error en el servidor."
    });
}

function moduloValido(modulo) {
    return MODULOS.includes(modulo);
}

function normalizarNombre(nombre) {
    return String(nombre || "").trim().toLowerCase();
}

function validarTexto(valor, etiqueta) {
    if (!String(valor || "").trim()) {
        throw new Error(`El campo ${etiqueta} es obligatorio.`);
    }

    return String(valor).trim();
}

function validarCantidad(valor) {
    const numero = Number(valor);

    if (!Number.isSafeInteger(numero) || numero <= 0) {
        throw new Error("La cantidad debe ser un número entero mayor que cero.");
    }

    return numero;
}

function validarImporte(valor) {
    const numero = Number(valor);

    if (!Number.isFinite(numero) || numero < 0) {
        throw new Error("El importe debe ser un número válido y no negativo.");
    }

    return numero;
}

function obtenerDatos(fila) {
    if (!fila) return null;

    try {
        return {
            ...fila,
            datos: JSON.parse(fila.datos)
        };
    } catch {
        return {
            ...fila,
            datos: {}
        };
    }
}

function obtenerRegistros(modulo) {
    return db.prepare(`
        SELECT * FROM registros
        WHERE modulo = ?
        ORDER BY id DESC
    `).all(modulo).map(obtenerDatos);
}

function obtenerRegistro(modulo, id) {
    return obtenerDatos(
        db.prepare(`
            SELECT * FROM registros
            WHERE modulo = ? AND id = ?
        `).get(modulo, Number(id))
    );
}

function guardarRegistro(modulo, datos) {
    const resultado = db.prepare(`
        INSERT INTO registros (modulo, datos)
        VALUES (?, ?)
    `).run(modulo, JSON.stringify(datos));

    return obtenerRegistro(modulo, Number(resultado.lastInsertRowid));
}

function actualizarRegistro(modulo, id, datos) {
    db.prepare(`
        UPDATE registros
        SET datos = ?
        WHERE modulo = ? AND id = ?
    `).run(JSON.stringify(datos), modulo, Number(id));

    return obtenerRegistro(modulo, id);
}

function eliminarRegistroBD(modulo, id) {
    return db.prepare(`
        DELETE FROM registros
        WHERE modulo = ? AND id = ?
    `).run(modulo, Number(id));
}

function iniciarTransaccion(callback) {
    db.exec("BEGIN IMMEDIATE");

    try {
        const resultado = callback();
        db.exec("COMMIT");
        return resultado;
    } catch (error) {
        db.exec("ROLLBACK");
        throw error;
    }
}

// ==========================================
// STOCK
// ==========================================

function buscarProducto(modulo, nombre) {
    return obtenerRegistros(modulo).find(registro =>
        normalizarNombre(registro.datos.nombre) === normalizarNombre(nombre)
    );
}

function registrarMovimiento(producto, modulo, tipo, cantidad, detalle) {
    db.prepare(`
        INSERT INTO movimientos_stock
        (producto, modulo, tipo, cantidad, detalle)
        VALUES (?, ?, ?, ?, ?)
    `).run(producto, modulo, tipo, cantidad, detalle || "");
}

function modificarStock(modulo, nombre, cantidad, tipo, detalle) {
    if (!["libros", "stock-cafeteria"].includes(modulo)) {
        throw new Error("El módulo no permite movimientos de stock.");
    }

    const producto = buscarProducto(modulo, nombre);

    if (!producto) {
        throw new Error(`No se encontró el producto "${nombre}".`);
    }

    const stockActual = Number(producto.datos.stock);

    if (!Number.isSafeInteger(stockActual) || stockActual < 0) {
        throw new Error(`El stock de "${nombre}" no es válido.`);
    }

    const nuevoStock = tipo === "ENTRADA"
        ? stockActual + cantidad
        : stockActual - cantidad;

    if (nuevoStock < 0) {
        throw new Error(
            `No hay stock suficiente de "${nombre}". Disponible: ${stockActual}.`
        );
    }

    actualizarRegistro(modulo, producto.id, {
        ...producto.datos,
        stock: nuevoStock
    });

    registrarMovimiento(nombre, modulo, tipo, cantidad, detalle);

    return nuevoStock;
}

function validarProducto(datos) {
    validarTexto(datos.nombre, "nombre");

    if (datos.precio === undefined || datos.precio === "") {
        throw new Error("El precio es obligatorio.");
    }

    validarImporte(datos.precio);

    if (datos.stock === undefined || datos.stock === "") {
        throw new Error("El stock es obligatorio.");
    }

    const stock = Number(datos.stock);

    if (!Number.isSafeInteger(stock) || stock < 0) {
        throw new Error("El stock debe ser un número entero igual o mayor que cero.");
    }
}

function validarDatosModulo(modulo, datos) {
    if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
        throw new Error("Los datos enviados no son válidos.");
    }

    if (modulo === "libros" || modulo === "stock-cafeteria") {
        validarProducto(datos);
    }

    if (modulo === "ventas") {
        validarTexto(datos.cliente, "cliente");
        validarTexto(datos.libro, "libro");
        validarCantidad(datos.cantidad);
        validarImporte(datos.precio);
    }

    if (modulo === "pedidos") {
        validarTexto(datos.cliente, "cliente");
        validarTexto(datos.producto, "producto");
        validarCantidad(datos.cantidad);
        validarImporte(datos.total);
    }

    if (modulo === "talleres") {
        validarTexto(datos.nombre, "nombre del taller");
        validarCantidad(datos.cupo);
        validarImporte(datos.precio);
    }

    if (modulo === "inscripciones") {
        validarTexto(datos.participante, "participante");
        validarTexto(datos.taller, "taller");
    }
}

// ==========================================
// VENTAS DE LIBRERÍA
// ==========================================

function guardarVenta(datos, id = null) {
    return iniciarTransaccion(() => {
        validarDatosModulo("ventas", datos);

        const cantidad = validarCantidad(datos.cantidad);
        const precio = validarImporte(datos.precio);

        if (id !== null) {
            const anterior = obtenerRegistro("ventas", id);

            if (!anterior) {
                throw new Error("La venta no existe.");
            }

            modificarStock(
                "libros",
                anterior.datos.libro,
                Number(anterior.datos.cantidad),
                "ENTRADA",
                "Reversión de venta editada"
            );
        }

        modificarStock(
            "libros",
            datos.libro,
            cantidad,
            "SALIDA",
            "Venta de librería"
        );

        const venta = {
            ...datos,
            cantidad,
            precio,
            total: cantidad * precio
        };

        if (id !== null) {
            return actualizarRegistro("ventas", id, venta);
        }

        return guardarRegistro("ventas", venta);
    });
}

function eliminarVenta(id) {
    return iniciarTransaccion(() => {
        const venta = obtenerRegistro("ventas", id);

        if (!venta) {
            throw new Error("La venta no existe.");
        }

        modificarStock(
            "libros",
            venta.datos.libro,
            Number(venta.datos.cantidad),
            "ENTRADA",
            "Devolución por eliminación de venta"
        );

        eliminarRegistroBD("ventas", id);
    });
}

// ==========================================
// PEDIDOS DE CAFETERÍA
// ==========================================

function guardarPedido(datos, id = null) {
    return iniciarTransaccion(() => {
        validarDatosModulo("pedidos", datos);

        const cantidad = validarCantidad(datos.cantidad);
        const total = validarImporte(datos.total);

        if (id !== null) {
            const anterior = obtenerRegistro("pedidos", id);

            if (!anterior) {
                throw new Error("El pedido no existe.");
            }

            if (anterior.datos.estado !== "Cancelado") {
                modificarStock(
                    "stock-cafeteria",
                    anterior.datos.producto,
                    Number(anterior.datos.cantidad),
                    "ENTRADA",
                    "Reversión de pedido editado"
                );
            }
        }

        const pedido = {
            ...datos,
            cantidad,
            total,
            estado: datos.estado || "Pendiente"
        };

        if (pedido.estado !== "Cancelado") {
            modificarStock(
                "stock-cafeteria",
                pedido.producto,
                cantidad,
                "SALIDA",
                "Pedido de cafetería"
            );
        }

        if (id !== null) {
            return actualizarRegistro("pedidos", id, pedido);
        }

        return guardarRegistro("pedidos", pedido);
    });
}

function eliminarPedido(id) {
    return iniciarTransaccion(() => {
        const pedido = obtenerRegistro("pedidos", id);

        if (!pedido) {
            throw new Error("El pedido no existe.");
        }

        if (pedido.datos.estado !== "Cancelado") {
            modificarStock(
                "stock-cafeteria",
                pedido.datos.producto,
                Number(pedido.datos.cantidad),
                "ENTRADA",
                "Devolución por eliminación de pedido"
            );
        }

        eliminarRegistroBD("pedidos", id);
    });
}

// ==========================================
// INSCRIPCIONES Y CUPOS
// ==========================================

function validarCupoInscripcion(datos, idExcluir = null) {
    validarTexto(datos.participante, "participante");
    validarTexto(datos.taller, "taller");

    if (datos.estado === "Cancelado") return;

    const taller = obtenerRegistros("talleres").find(item =>
        normalizarNombre(item.datos.nombre) === normalizarNombre(datos.taller)
    );

    if (!taller) {
        throw new Error("No existe ese taller. Registralo primero.");
    }

    const cupo = Number(taller.datos.cupo);

    if (!Number.isSafeInteger(cupo) || cupo <= 0) {
        throw new Error("El cupo del taller no es válido.");
    }

    const ocupados = obtenerRegistros("inscripciones").filter(item => {
        if (idExcluir !== null && Number(item.id) === Number(idExcluir)) {
            return false;
        }

        return (
            normalizarNombre(item.datos.taller) === normalizarNombre(datos.taller) &&
            item.datos.estado !== "Cancelado"
        );
    }).length;

    if (ocupados >= cupo) {
        throw new Error(`El taller alcanzó su capacidad máxima de ${cupo} participantes.`);
    }
}

// ==========================================
// INICIO Y ESTADÍSTICAS
// ==========================================

app.get("/api", (req, res) => {
    res.json({
        mensaje: "Centro Cultural y Creativo conectado correctamente."
    });
});

app.get("/api/estadisticas", (req, res) => {
    try {
        const modulos = {};

        MODULOS.forEach(modulo => {
            modulos[modulo] = 0;
        });

        const conteos = db.prepare(`
            SELECT modulo, COUNT(*) AS total
            FROM registros
            GROUP BY modulo
        `).all();

        conteos.forEach(item => {
            modulos[item.modulo] = item.total;
        });

        const resumenPagos = db.prepare(`
            SELECT
                COALESCE(
                    SUM(CASE WHEN estado = 'Pagado' THEN monto ELSE 0 END),
                    0
                ) AS ingresos,
                COALESCE(
                    SUM(CASE WHEN estado = 'Pendiente' THEN 1 ELSE 0 END),
                    0
                ) AS pendientes
            FROM pagos
        `).get();

        modulos.pagos = db.prepare(`
            SELECT COUNT(*) AS total FROM pagos
        `).get().total;

        res.json({
            modulos,
            ingresos: resumenPagos.ingresos,
            pagosPendientes: resumenPagos.pendientes
        });
    } catch (error) {
        responderError(res, error, 500);
    }
});

// ==========================================
// ALERTAS
// ==========================================

app.get("/api/alertas", (req, res) => {
    try {
        const alertas = [];

        ["libros", "stock-cafeteria"].forEach(modulo => {
            obtenerRegistros(modulo).forEach(registro => {
                const stock = Number(registro.datos.stock);

                if (Number.isFinite(stock) && stock < 5) {
                    alertas.push({
                        id: registro.id,
                        nombre: registro.datos.nombre,
                        producto: registro.datos.nombre,
                        modulo,
                        stock
                    });
                }
            });
        });

        res.json(alertas);
    } catch (error) {
        responderError(res, error, 500);
    }
});

// ==========================================
// HISTORIAL DE STOCK
// ==========================================

app.get("/api/movimientos-stock", (req, res) => {
    try {
        const movimientos = db.prepare(`
            SELECT * FROM movimientos_stock
            ORDER BY id DESC
        `).all();

        res.json(movimientos);
    } catch (error) {
        responderError(res, error, 500);
    }
});

// ==========================================
// MOVIMIENTOS MANUALES
// ==========================================

app.post("/api/stock/:modulo/:id", (req, res) => {
    const { modulo, id } = req.params;
    const { tipo, cantidad, detalle } = req.body;

    if (!["libros", "stock-cafeteria"].includes(modulo)) {
        return res.status(400).json({
            error: "Este módulo no permite movimientos de stock."
        });
    }

    if (!["ENTRADA", "SALIDA"].includes(tipo)) {
        return res.status(400).json({
            error: "El tipo debe ser ENTRADA o SALIDA."
        });
    }

    try {
        const numero = validarCantidad(cantidad);
        const registro = obtenerRegistro(modulo, id);

        if (!registro) {
            throw new Error("El producto no existe.");
        }

        const stock = iniciarTransaccion(() =>
            modificarStock(
                modulo,
                registro.datos.nombre,
                numero,
                tipo,
                detalle || "Movimiento manual"
            )
        );

        res.json({
            mensaje: "Movimiento registrado correctamente.",
            stock
        });
    } catch (error) {
        responderError(res, error);
    }
});

// ==========================================
// PAGOS
// ==========================================

app.get("/api/pagos", (req, res) => {
    try {
        const pagos = db.prepare(`
            SELECT * FROM pagos
            ORDER BY id DESC
        `).all();

        res.json(pagos);
    } catch (error) {
        responderError(res, error, 500);
    }
});

app.post("/api/pagos", (req, res) => {
    try {
        const concepto = validarTexto(req.body.concepto, "concepto");
        const modulo = validarTexto(req.body.modulo, "módulo");
        const monto = validarImporte(req.body.monto);

        if (!MODULOS.includes(modulo) || modulo === "pagos") {
            throw new Error("El módulo relacionado no es válido.");
        }

        const metodo = String(req.body.metodo || "");

        const resultado = db.prepare(`
            INSERT INTO pagos
            (concepto, modulo, monto, metodo, estado)
            VALUES (?, ?, ?, ?, 'Pendiente')
        `).run(concepto, modulo, monto, metodo);

        const pago = db.prepare(`
            SELECT * FROM pagos WHERE id = ?
        `).get(Number(resultado.lastInsertRowid));

        res.status(201).json(pago);
    } catch (error) {
        responderError(res, error);
    }
});

app.put("/api/pagos/:id", (req, res) => {
    const { estado } = req.body;

    if (!["Pendiente", "Pagado"].includes(estado)) {
        return res.status(400).json({
            error: "El estado debe ser Pendiente o Pagado."
        });
    }

    try {
        const resultado = db.prepare(`
            UPDATE pagos SET estado = ?
            WHERE id = ?
        `).run(estado, Number(req.params.id));

        if (resultado.changes === 0) {
            return res.status(404).json({
                error: "No se encontró el pago."
            });
        }

        res.json({
            mensaje: "Estado del pago actualizado correctamente."
        });
    } catch (error) {
        responderError(res, error);
    }
});

app.delete("/api/pagos/:id", (req, res) => {
    try {
        const resultado = db.prepare(`
            DELETE FROM pagos WHERE id = ?
        `).run(Number(req.params.id));

        if (resultado.changes === 0) {
            return res.status(404).json({
                error: "No se encontró el pago."
            });
        }

        res.json({
            mensaje: "Pago eliminado correctamente."
        });
    } catch (error) {
        responderError(res, error);
    }
});

// ==========================================
// CONSULTAR MÓDULOS
// ==========================================

app.get("/api/:modulo", (req, res) => {
    const { modulo } = req.params;

    if (!moduloValido(modulo)) {
        return res.status(404).json({
            error: "El módulo no existe."
        });
    }

    try {
        if (modulo === "pagos") {
            return res.json(
                db.prepare("SELECT * FROM pagos ORDER BY id DESC").all()
            );
        }

        res.json(obtenerRegistros(modulo));
    } catch (error) {
        responderError(res, error, 500);
    }
});

// ==========================================
// CREAR REGISTROS
// ==========================================

app.post("/api/:modulo", (req, res) => {
    const { modulo } = req.params;
    const datos = req.body;

    if (!moduloValido(modulo) || modulo === "pagos") {
        return res.status(404).json({
            error: "El módulo no existe."
        });
    }

    try {
        validarDatosModulo(modulo, datos);

        let resultado;

        if (modulo === "ventas") {
            resultado = guardarVenta(datos);
        } else if (modulo === "pedidos") {
            resultado = guardarPedido(datos);
        } else if (modulo === "inscripciones") {
            validarCupoInscripcion(datos);
            resultado = guardarRegistro(modulo, datos);
        } else {
            resultado = guardarRegistro(modulo, datos);
        }

        res.status(201).json(resultado);
    } catch (error) {
        responderError(res, error);
    }
});

// ==========================================
// EDITAR REGISTROS
// ==========================================

app.put("/api/:modulo/:id", (req, res) => {
    const { modulo, id } = req.params;
    const datos = req.body;

    if (!moduloValido(modulo) || modulo === "pagos") {
        return res.status(404).json({
            error: "El módulo no existe."
        });
    }

    try {
        const anterior = obtenerRegistro(modulo, id);

        if (!anterior) {
            return res.status(404).json({
                error: "No se encontró el registro."
            });
        }

        validarDatosModulo(modulo, datos);

        let resultado;

        if (modulo === "ventas") {
            resultado = guardarVenta(datos, Number(id));
        } else if (modulo === "pedidos") {
            resultado = guardarPedido(datos, Number(id));
        } else if (modulo === "inscripciones") {
            validarCupoInscripcion(datos, Number(id));
            resultado = actualizarRegistro(modulo, id, datos);
        } else {
            resultado = actualizarRegistro(modulo, id, datos);
        }

        res.json(resultado);
    } catch (error) {
        responderError(res, error);
    }
});

// ==========================================
// ELIMINAR REGISTROS
// ==========================================

app.delete("/api/:modulo/:id", (req, res) => {
    const { modulo, id } = req.params;

    if (!moduloValido(modulo) || modulo === "pagos") {
        return res.status(404).json({
            error: "El módulo no existe."
        });
    }

    try {
        const registro = obtenerRegistro(modulo, id);

        if (!registro) {
            return res.status(404).json({
                error: "No se encontró el registro."
            });
        }

        if (modulo === "ventas") {
            eliminarVenta(Number(id));
        } else if (modulo === "pedidos") {
            eliminarPedido(Number(id));
        } else {
            eliminarRegistroBD(modulo, id);
        }

        res.json({
            mensaje: "Registro eliminado correctamente."
        });
    } catch (error) {
        responderError(res, error);
    }
});

// ==========================================
// ERRORES
// ==========================================

app.use((req, res) => {
    res.status(404).json({
        error: "La dirección solicitada no existe."
    });
});

app.listen(PORT, () => {
    console.log("-----------------------------------------");
    console.log("CENTRO CULTURAL Y CREATIVO");
    console.log(`Servidor funcionando en http://localhost:${PORT}`);
    console.log("-----------------------------------------");
});