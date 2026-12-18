// ===== Кешаня: редактор дня =====

// День, який зараз редагуємо (чернетка, в dni потрапляє тільки після "Завершити")
// Яка активність зараз у режимі редагування прямо в рядку
let redagAkt = null;
let cur = null;
let peretyaguvanyj = null;   // іконка з правого боку
let perestavlyanyj = null;   // активність зі списку, яку переставляємо

// Плавно зсуває заповнені активності, коли DOM міняє їх місцями
function zRuhom(batko, zminy) {
    const stari = new Map();
    batko.querySelectorAll(":scope > .slot.filled").forEach(function (el) {
        stari.set(el, el.getBoundingClientRect().top);
    });

    zminy();

    batko.querySelectorAll(":scope > .slot.filled").forEach(function (el) {
        if (!stari.has(el)) return;
        const dy = stari.get(el) - el.getBoundingClientRect().top;
        if (!dy) return;
        el.style.transition = "none";
        el.style.transform = "translateY(" + dy + "px)";
        el.offsetHeight; // перемальовка, щоб анімація стартувала з правильного місця
        el.style.transition = "transform 0.2s ease";
        el.style.transform = "";
    });
}

// Переставляє активність у межах групи
function perenesty(g, from, to) {
    const filled = g.slots.filter(s => s.mistce);
    if (from < 0 || from >= filled.length) return;
    const item = filled.splice(from, 1)[0];
    const pos = Math.min(to > from ? to - 1 : to, filled.length);
    filled.splice(pos, 0, item);
    g.slots = filled.concat([{ mistce: null }]);
}

// Перетворює текст тривалості на хвилини: "45" або "12:00-13:00"
function hvylyny(tekst) {
    const t = (tekst || "").trim();
    const m = t.match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
    if (m) {
        let r = (+m[3]) * 60 + (+m[4]) - ((+m[1]) * 60 + (+m[2]));
        if (r < 0) r += 1440; // проміжок через північ
        return r;
    }
    if (/^\d+$/.test(t)) return +t;
    return 0;
}

// Сума тривалостей активностей у групі, наприклад "Разом: 2 год 15 хв"
function formatSuma(g) {
    const vsogo = g.slots.reduce((sum, x) => sum + (x.mistce ? hvylyny(x.trv) : 0), 0);
    if (vsogo === 0) return "";
    const god = Math.floor(vsogo / 60);
    const hv = vsogo % 60;
    return "Разом: " + god + " год " + hv + " хв";
}

// Поле часу підлаштовується під довжину тексту
function pidlashtuvaty(el) {
    const n = el.value.length || el.placeholder.length;
    el.style.width = (n + 3) + "ch";
}
// Галочка і цятка: цятка червона, поки не відмічено, зелена після
function zrobModul(s) {
    const wrap = document.createElement("span");
    wrap.className = "zrob-wrap";

    const galochka = document.createElement("input");
    galochka.type = "checkbox";
    galochka.checked = !!s.zrobleno;
    galochka.addEventListener("change", function () {
        perevernutyZrobleno(s);
    });

    const cyatka = document.createElement("span");
    cyatka.className = "cyatka " + (s.zrobleno ? "zelena" : "chervona");

    wrap.appendChild(galochka);
    wrap.appendChild(cyatka);
    return wrap;
}
// Перемикає стан "зроблено" для активності або їжі
function perevernutyZrobleno(s) {
    s.zrobleno = !s.zrobleno;
    zberehtyDni();
    renderBloky();
}
// Меню Редагувати / Видалити для активності в мітці (правий клік або затримання)
function pokazatyMenuAktyvnosti(x, y, g, si) {
    menu.innerHTML = "";

    const ed = document.createElement("button");
    ed.textContent = "Редагувати";
    ed.addEventListener("click", function () {
        hideMenu();
        redagAkt = { g: g, si: si };
        renderBloky();
    });

    const vd = document.createElement("button");
    vd.textContent = "Видалити";
    vd.addEventListener("click", function () {
        hideMenu();
        g.slots.splice(si, 1);
        renderBloky();
    });

    menu.appendChild(ed);
    menu.appendChild(vd);
    menu.style.left = x + "px";
    menu.style.top = y + "px";
    menu.hidden = false;
}
// Зберігає поточний день одразу, щоб нічого не губилося при "Назад"
function avtozberezhennya() {
    if (!cur) return;
    const ye = [...cur.akt, ...cur.khar].some(function (g) {
        return g.ch && g.chas || g.slots.some(function (s) { return s.mistce; });
    });
    if (!ye) return;
    if (cur.orig && cur.orig !== cur.data) delete dni[cur.orig];
    dni[cur.data] = { akt: kopiya(cur.akt), khar: kopiya(cur.khar) };
    cur.orig = cur.data;
    zberehtyDni();
}
function vidkrytyEditor() {
    document.getElementById("red-data").value = cur.data;
    pokazatyEkran("redaktor");
    renderBloky();
    renderIkony();
}

// Новий день: одразу одна мітка часу з полем "Вибрати час" і місцем для активності
function pochatyNovyjDen(data) {
    cur = {
        data: data,
        orig: null,
        akt: [novaHrupa(true)],
        khar: [novaHrupa(true)]
    };
    normalizuvaty(cur.akt);
    normalizuvaty(cur.khar);
    vidkrytyEditor();
}

// Вже збережений день: відкриваємо копію для редагування
function vidkrytyZbereghenyDen(data) {
    cur = {
        data: data,
        orig: data,
        akt: kopiya(dni[data].akt),
        khar: kopiya(dni[data].khar)
    };
    vidkrytyEditor();
}
// Поле пошуку, нотатка і зона для перетягування іконок у порожній активності
function poshukovePole(s, k, slot) {
    const ryad = document.createElement("div");
    ryad.className = "poshuk-ryad";

    // Перетягування іконки справа в цей рядок
    ryad.addEventListener("dragover", function (e) {
        if (peretyaguvanyj && peretyaguvanyj.k === k) e.preventDefault();
    });
    ryad.addEventListener("drop", function (e) {
        e.preventDefault();
        if (s.mistce || !peretyaguvanyj || peretyaguvanyj.k !== k) return;
        s.mistce = { emoji: peretyaguvanyj.emoji, tekst: peretyaguvanyj.tekst };
        renderBloky();
    });

    const obgortka = document.createElement("div");
    obgortka.className = "poshuk-obg";

    const pole = document.createElement("input");
    pole.type = "text";
    pole.className = "zona poshuk-pole";
    pole.placeholder = KAT[k].mistce;

    const spysok = document.createElement("div");
    spysok.className = "poshuk-spysok";
    spysok.hidden = true;

    let varianty = [];
    let aktyvnyj = -1; // індекс підсвіченого варіанта, -1 означає жодного

    function vstavyty(ik) {
        s.mistce = { emoji: ik.emoji, tekst: ik.tekst };
        renderBloky();
    }

    function pidsvitytyVariant(i) {
        const vsi = spysok.querySelectorAll(".poshuk-variant");
        vsi.forEach(function (el, j) { el.classList.toggle("aktyvnyj", j === i); });
        if (vsi[i]) vsi[i].scrollIntoView({ block: "nearest" });
    }

    function pokazatyVarianty() {
        const q = pole.value.trim().toLowerCase();
        spysok.innerHTML = "";
        varianty = ikony[k].filter(ik => ik.tekst.toLowerCase().includes(q));
        aktyvnyj = -1;
        varianty.forEach(function (ik) {
            const v = document.createElement("div");
            v.className = "poshuk-variant";
            v.textContent = ik.emoji + " " + ik.tekst;
            // mousedown спрацьовує раніше за blur, тож список встигає отримати клік
            v.addEventListener("mousedown", function (e) {
                e.preventDefault();
                vstavyty(ik);
            });
            spysok.appendChild(v);
        });
        spysok.hidden = varianty.length === 0;
    }

    pole.addEventListener("focus", pokazatyVarianty);
    pole.addEventListener("input", pokazatyVarianty);
    pole.addEventListener("blur", function () { spysok.hidden = true; });

    pole.addEventListener("keydown", function (e) {
        if (spysok.hidden) return;
        const n = varianty.length;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            aktyvnyj = (aktyvnyj + 1) % n;
            pidsvitytyVariant(aktyvnyj);
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            aktyvnyj = aktyvnyj <= 0 ? n - 1 : aktyvnyj - 1;
            pidsvitytyVariant(aktyvnyj);
        } else if (e.key === "Enter" && aktyvnyj >= 0) {
            e.preventDefault();
            vstavyty(varianty[aktyvnyj]);
        } else if (e.key === "Escape") {
            spysok.hidden = true;
        }
    });

    obgortka.appendChild(pole);
    obgortka.appendChild(spysok);
    ryad.appendChild(obgortka);

    // Нотатка тільки для активностей
    if (k === "akt") {
        const nota = document.createElement("input");
        nota.type = "text";
        nota.className = "nota-pole";
        nota.placeholder = "Нотатка";
        nota.addEventListener("keydown", function (e) {
            if (e.key !== "Enter") return;
            const t = nota.value.trim();
            if (!t) return;
            s.mistce = { emoji: "📝", tekst: t };
            renderBloky();
        });
        ryad.appendChild(nota);
    }

    slot.appendChild(ryad);
}

pole.addEventListener("focus", pokazatyVarianty);
pole.addEventListener("input", pokazatyVarianty);
pole.addEventListener("blur", function () { spysok.hidden = true; });

obgortka.appendChild(pole);
obgortka.appendChild(spysok);
ryad.appendChild(obgortka);

// Нотатка тільки для активностей
if (k === "akt") {
    const nota = document.createElement("input");
    nota.type = "text";
    nota.className = "nota-pole";
    nota.placeholder = "Нотатка";
    nota.addEventListener("keydown", function (e) {
        if (e.key !== "Enter") return;
        const t = nota.value.trim();
        if (!t) return;
        // Емоджі 📝 для нотаток, іконку в список не додаємо
        s.mistce = { emoji: "📝", tekst: t };
        renderBloky();
    });
    ryad.appendChild(nota);
}

slot.appendChild(ryad);

function renderBloky() {
    avtozberezhennya();

    ["akt", "khar"].forEach(function (k) {
        const kont = document.getElementById("blok-" + k);
        kont.innerHTML = "";

        const h = document.createElement("h3");
        h.textContent = KAT[k].nazva;
        kont.appendChild(h);

        const grupy = cur[k];
        normalizuvaty(grupy);

        grupy.forEach(function (g, gi) {
            const gr = document.createElement("div");
            gr.className = "gruppa";

            // Мітка часу тільки для груп, створених кнопкою
            if (g.ch) {
                const ryad = document.createElement("div");
                ryad.className = "chas-ryad";

                const chas = document.createElement("input");
                chas.type = "text";
                chas.className = "chas-pole";
                chas.placeholder = "Вибрати час";
                chas.value = g.chas;
                pidlashtuvaty(chas);
                chas.addEventListener("input", function () {
                    g.chas = chas.value;
                    pidlashtuvaty(chas);
                    zberehtyDni();
                });
                ryad.appendChild(chas);

                // Видалити всю мітку разом з її активностями (з підтвердженням)
                if (grupy.length > 1) {
                    const vydal = document.createElement("button");
                    vydal.className = "hrestyk";
                    vydal.textContent = "×";
                    vydal.title = "Видалити мітку з активностями";
                    vydal.addEventListener("click", function () {
                        potverdyty("Точно цього хочеш?", function () {
                            grupy.splice(gi, 1);
                            if (grupy.length === 0) grupy.push(novaHrupa(false));
                            renderBloky();
                        });
                    });
                    ryad.appendChild(vydal);
                }
                gr.appendChild(ryad);
            }

            g.slots.forEach(function (s, si) {
                const slot = document.createElement("div");
                slot.className = "slot";
                slot._s = s;

                // Переміщення всередині тієї самої групи
                slot.addEventListener("dragover", function (e) {
                    const d = perestavlyanyj;
                    if (!d || d.k !== k || slot.parentElement !== d.el.parentElement) return;
                    e.preventDefault();
                    if (slot === d.el || !s.mistce) return;

                    const r = slot.getBoundingClientRect();
                    const pislya = e.clientY > r.top + r.height / 2;
                    const ref = pislya ? slot.nextSibling : slot;
                    if (ref === d.el || ref === d.el.nextSibling) return;

                    const batko = slot.parentElement;
                    zRuhom(batko, function () {
                        batko.insertBefore(d.el, ref);
                    });
                });

                if (s.mistce) {
                    slot.classList.add("filled");

                    const ob = document.createElement("div");
                    ob.className = "zafiksovano";

                    // Три лінії: тільки за них можна перетягувати
                    const ruchka = document.createElement("span");
                    ruchka.className = "ruchka";
                    ruchka.draggable = true;
                    ruchka.title = "Перетягнути";

                    ruchka.addEventListener("dragstart", function (e) {
                        perestavlyanyj = { k: k, el: slot };
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", s.mistce.tekst);
                        e.dataTransfer.setDragImage(slot, 12, 12);
                        requestAnimationFrame(function () { slot.classList.add("tyagnet"); });
                    });

                    ruchka.addEventListener("dragend", function (e) {
                        slot.classList.remove("tyagnet");
                        perestavlyanyj = null;
                        if (e.dataTransfer.dropEffect === "none") {
                            renderBloky();
                            return;
                        }
                        g.slots = Array.from(gr.querySelectorAll(":scope > .slot")).map(el => el._s);
                        renderBloky();
                    });
                    // Телефон: перетягування тільки за три лінії, без прокрутки сторінки
                    ruchka.addEventListener("touchstart", function (e) {
                        e.stopPropagation(); // полоски не запускають меню затримання
                        perestavlyanyj = { k: k, el: slot };
                        slot.classList.add("tyagnet");
                    }, { passive: true });

                    ruchka.addEventListener("touchmove", function (e) {
                        e.preventDefault();  // блокуємо прокрутку сторінки
                        e.stopPropagation();
                        const d = perestavlyanyj;
                        if (!d || d.el !== slot) return;

                        // Який елемент під пальцем зараз
                        const t = e.touches[0];
                        const pid = document.elementFromPoint(t.clientX, t.clientY);
                        const cel = pid && pid.closest(".slot");
                        // Переставляємо тільки всередині тієї самої мітки і тільки на заповнені місця
                        if (!cel || cel === slot || cel.parentElement !== slot.parentElement) return;
                        if (!cel._s || !cel._s.mistce) return;

                        const r = cel.getBoundingClientRect();
                        const pislya = t.clientY > r.top + r.height / 2;
                        const ref = pislya ? cel.nextSibling : cel;
                        if (ref === slot || ref === slot.nextSibling) return;

                        const batko = slot.parentElement;
                        zRuhom(batko, function () {
                            batko.insertBefore(slot, ref);
                        });
                    }, { passive: false });

                    // Палець відпущено: зберігаємо новий порядок, як при dragend
                    const zavershytyTouch = function () {
                        if (!perestavlyanyj || perestavlyanyj.el !== slot) return;
                        slot.classList.remove("tyagnet");
                        perestavlyanyj = null;
                        g.slots = Array.from(gr.querySelectorAll(":scope > .slot")).map(el => el._s);
                        renderBloky();
                    };
                    ruchka.addEventListener("touchend", zavershytyTouch);
                    ruchka.addEventListener("touchcancel", zavershytyTouch);
                    const jeRedag = redagAkt && redagAkt.g === g && redagAkt.si === si;

                    if (jeRedag) {
                        const emo = document.createElement("span");
                        emo.textContent = s.mistce.emoji;

                        const nazvaPole = document.createElement("input");
                        nazvaPole.type = "text";
                        nazvaPole.className = "nazva-pole";
                        nazvaPole.value = s.mistce.tekst;

                        ob.appendChild(ruchka);
                        ob.appendChild(emo);
                        ob.appendChild(nazvaPole);
                        ob.appendChild(zrobModul(s));

                        // Рядок з кнопками під активністю
                        const bar = document.createElement("div");
                        bar.className = "redag-bar";

                        const ok = document.createElement("button");
                        ok.textContent = "Ок";
                        ok.addEventListener("click", function () {
                            const tx = nazvaPole.value.trim();
                            if (tx) s.mistce = { emoji: s.mistce.emoji, tekst: tx };
                            const tp = ob.querySelector(".trv-pole");
                            if (tp) s.trv = tp.value.trim();
                            redagAkt = null;
                            renderBloky();
                        });

                        const sk = document.createElement("button");
                        sk.textContent = "Скасувати";
                        sk.addEventListener("click", function () {
                            redagAkt = null;
                            renderBloky();
                        });

                        // Enter підтверджує, Esc скасовує
                        nazvaPole.addEventListener("keydown", function (e) {
                            if (e.key === "Enter") ok.click();
                            if (e.key === "Escape") sk.click();
                        });

                        bar.appendChild(ok);
                        bar.appendChild(sk);
                        ob.appendChild(bar);
                        setTimeout(function () { nazvaPole.focus(); }, 0);
                    } else {
                        const tekst = document.createElement("span");
                        tekst.textContent = s.mistce.emoji + " " + s.mistce.tekst;
                        ob.appendChild(ruchka);
                        ob.appendChild(tekst);
                    }

                    // Поле тривалості тільки для активностей
                    if (k === "akt") {
                        const trv = document.createElement("input");
                        trv.type = "text";
                        trv.className = "trv-pole";
                        trv.placeholder = "12:00-13:00";
                        trv.value = s.trv || "";
                        trv.addEventListener("input", function () {
                            s.trv = trv.value;
                            const sumaEl = gr.querySelector(".suma");
                            if (sumaEl) sumaEl.textContent = formatSuma(g);
                            zberehtyDni();
                        });
                        ob.appendChild(trv);
                    }
                    // Галочка і цятка в самому кінці рядка, після поля тривалості
                    ob.appendChild(zrobModul(s));

                    // Правий клік на ПК або затримання на телефоні: меню Редагувати / Видалити
                    ob.addEventListener("contextmenu", function (e) {
                        e.preventDefault();
                        pokazatyMenuAktyvnosti(e.clientX, e.clientY, g, si);
                    });
                    let taimerA = null;
                    ob.addEventListener("touchstart", function (e) {
                        const t = e.touches[0];
                        taimerA = setTimeout(function () {
                            pokazatyMenuAktyvnosti(t.clientX, t.clientY, g, si);
                        }, 500);
                    }, { passive: true });
                    ob.addEventListener("touchend", function () { clearTimeout(taimerA); });
                    ob.addEventListener("touchmove", function () { clearTimeout(taimerA); });

                    slot.appendChild(ob);
                } else {
                    // Порожнє поле: пошук збережених іконок, нотатка або перетягування
                    poshukovePole(s, k, slot);
                }

                gr.appendChild(slot);
            });

            // Сума тривалостей в кінці мітки, тільки для активностей
            if (k === "akt") {
                const suma = document.createElement("div");
                suma.className = "suma";
                suma.textContent = formatSuma(g);
                gr.appendChild(suma);
            }

            kont.appendChild(gr);
        });

        const dodatyMitku = document.createElement("button");
        dodatyMitku.textContent = "Додати часову мітку";
        dodatyMitku.addEventListener("click", function () {
            cur[k].push(novaHrupa(true));
            normalizuvaty(cur[k]);
            renderBloky();
        });
        kont.appendChild(dodatyMitku);
    });
}
// Кнопки редактора
document.getElementById("red-data").addEventListener("change", function (e) {
    if (!cur || !e.target.value) return;
    cur.data = e.target.value;
});

document.getElementById("red-nazad").addEventListener("click", function () {
    cur = null;
    pokazatyEkran("spysok");
    pokazatyMinuli();
});

document.getElementById("red-zavershyty").addEventListener("click", function () {
    if (!cur) return;
    // Якщо дату змінили у збереженого дня, старий запис прибираємо
    if (cur.orig && cur.orig !== cur.data) delete dni[cur.orig];
    dni[cur.data] = { akt: cur.akt, khar: cur.khar };
    zberehtyDni();
    cur = null;
    pokazatyEkran("spysok");
    pokazatyMinuli();
});