// Inicio del área privada: resumen de la actividad del usuario.
// Espera a que lleguen los datos del servidor (ver datos.js).
AV.listo.then(() => {

  const usuario = AV.leer("usuario");
  const entregas = AV.leer("entregas");
  const inscripciones = AV.leer("inscripciones");

  document.querySelector("#saludo-nombre").textContent = usuario.nombre.split(" ")[0];
  document.querySelector("#codigo-inicio").textContent = usuario.codigo;

  // ---------- Números ----------
  document.querySelector("#stat-kg").textContent = AV.numero(AV.kgReciclados());
  document.querySelector("#stat-entregas").textContent = AV.entregasValidas().length;

  const ranking = AV.rankingConUsuario();
  const yo = ranking.find((r) => r.esUsuario);
  document.querySelector("#stat-ranking").textContent = "#" + yo.posicion;

  // ---------- Últimas entregas ----------
  const ultimas = [...entregas].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 4);
  document.querySelector("#ultimas-entregas").innerHTML = ultimas.map((e) => `
    <tr class="${e.anulada ? "fila-anulada" : ""}">
      <td>${AV.fecha(e.fecha)}</td>
      <td>${AV.esc(AV.MATERIALES[e.material].nombre)}${e.anulada ? " " + AV.etiquetaEstado("Anulada") : ""}</td>
      <td>${AV.esc(AV.nombreLugar(e))}</td>
      <td class="numero">${AV.numero(e.kg)}</td>
      <td class="numero ${e.anulada ? "" : "puntos-mas"}">${e.anulada ? "0" : "+" + AV.numero(e.puntos)}</td>
    </tr>`).join("") || `<tr><td colspan="5" class="vacio">Aún no tienes entregas. Lleva tu material a un punto de acopio.</td></tr>`;

  // ---------- Próximas campañas en las que está inscrito ----------
  const hoy = AV.hoyISO();
  const proximas = AV.CAMPANIAS
    .filter((c) => inscripciones.includes(c.id) && c.fecha >= hoy)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  document.querySelector("#proximas-campanias").innerHTML = proximas.map((c) => `
    <li>
      <span class="icono-redondo"><i class="fa-solid fa-calendar-days"></i></span>
      <span class="lista-filas__texto">
        <strong>${AV.esc(c.titulo)}</strong>
        <small>${AV.fecha(c.fecha)} · ${c.hora} h · ${AV.esc(c.lugar)}</small>
      </span>
      <span class="etiqueta">+${c.extra} pts</span>
    </li>`).join("") || `<li class="vacio">No estás inscrito en ninguna campaña próxima. <a class="card__enlace" href="campanias.html">Busca una</a></li>`;

  // ---------- Siguiente recompensa (la más barata que todavía no alcanza) ----------
  const saldo = AV.saldo();
  const siguiente = AV.RECOMPENSAS.filter((r) => r.puntos > saldo).sort((a, b) => a.puntos - b.puntos)[0];
  const metaEl = document.querySelector("#siguiente-recompensa");

  if (siguiente) {
    const porcentaje = Math.min(100, Math.round((saldo / siguiente.puntos) * 100));
    metaEl.innerHTML = `
      <div class="lista-filas__texto"><strong><i class="fa-solid ${siguiente.icono}"></i> ${AV.esc(siguiente.nombre)}</strong></div>
      <div class="progreso" role="progressbar" aria-valuenow="${porcentaje}" aria-valuemin="0" aria-valuemax="100"><i style="width:${porcentaje}%"></i></div>
      <div class="meta__texto"><span><strong>${AV.numero(saldo)}</strong> de ${AV.numero(siguiente.puntos)} pts</span><span>Te faltan ${AV.numero(siguiente.puntos - saldo)}</span></div>`;
  } else {
    metaEl.innerHTML = `<p class="vacio">¡Ya te alcanza para cualquier recompensa del catálogo!</p>`;
  }

  // ---------- Ranking: los 5 primeros y el usuario ----------
  const visibles = ranking.filter((r) => r.posicion <= 5 || r.esUsuario);
  document.querySelector("#ranking").innerHTML = visibles.map((r) => `
    <li class="ranking__fila${r.esUsuario ? " es-usuario" : ""}">
      <span class="ranking__pos">${r.posicion}</span>
      <span class="ranking__nombre">${r.esUsuario ? "Tú" : AV.esc(r.nombre)}<span class="ranking__carrera">${AV.esc(r.carrera)}</span></span>
      <span class="ranking__puntos">${AV.numero(r.puntos)}<small>pts del mes</small></span>
    </li>`).join("");

});
