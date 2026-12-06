---
title: Cinética química
translationKey: "/recursos-fisica-quimica/apuntes/2bach/quimica/cinetica-quimica/slides"
summary: "Velocidad de reacción. Ecuaciones cinéticas. Orden de reacción. Mecanismos de reacción."
url: "/recursos-fisica-quimica/apuntes/2bach/quimica/cinetica-quimica/diapositivas/"

slides:
  # Choose a theme from https://github.com/hakimel/reveal.js#theming
  theme: white
  # Choose a code highlighting style (if highlighting enabled in `params.toml`)
  #   Light style: github. Dark style: dracula (default).
  highlight_style:

  reveal_options:
    hash: true
type: slides
slide_resources:
  "qrcode.svg": "slide-es-qrcode.svg"
---

<section data-background-image="/media/logo-diapositivas.svg, qrcode.svg" data-background-size="10%" data-background-position="3.629% 5%, 96.371% 5%">

# Cinética química

- [Teorías de reacciones químicas](#/2)
- [Mecanismos de reacción](#/3)
- [Velocidad de reacción](#/4)
- [Ecuaciones cinéticas](#/5)
- [Factores que influyen en la velocidad de reacción](#/6)

Descarga estas diapositivas en formato PDF [📥](#/PDF)

</section>

---

La **cinética química** es la **rama** de la **química física** que se ocupa de **comprender** las **velocidades** de las **reacciones químicas**.

---

{{% section %}}

## Teorías de reacciones químicas

- [Teoría de las colisiones](#/2/1)
- [Teoría del estado de transición o del complejo activado](#/2/5)

(continúa hacia abajo)

👇

---

### Teoría de las colisiones
La **teoría de las colisiones**, propuesta por Lewis en 1918, explica una reacción desde el **punto de vista dinámico**.

---

Nos dice que las reacciones se producen a partir de choques entre las moléculas de los reactivos.

---

Para que estos choques sean **eficaces**, las moléculas han de tener suficiente energía ([**energía de activación**](https://es.wikipedia.org/wiki/Energía_de_activación)) y una orientación adecuada.

---

{{< figure library="true" src="cinetica-quimica-2bach-quimica/teoria-colisiones.svg" title="Adaptada de https://www.coursehero.com/sg/general-chemistry/collision-theory/." lightbox="false" width="100%" >}}

---

### Teoría del estado de transición o del complejo activado

La **teoría del estado de transición**, propuesta por Henry Eyring en 1935, explica una reacción química desde el **punto de vista energético**.

---

Cuando las moléculas de los reactivos chocan, dan lugar a un **estado de transición**, muy inestable, donde se forma un **complejo activado**, en el que unos enlaces se están formando y otros rompiendo.

---

{{< figure library="true" src="cinetica-quimica-2bach-quimica/teoria-estado-transicion.svg" title="Cuanto menor sea la energía de activación, más rápida será la reacción química." lightbox="false" width="100%" >}}

{{% /section %}}

---

{{% section %}}

## Mecanismos de reacción

El **mecanismo** de una **reacción** es el conjunto de procesos o reacciones elementales por los que se produce el cambio químico global.

(continúa hacia abajo)

👇

---

Las especies que no aparecen en la reacción global se denominan **intermedios de reacción**, ya que se producen en un proceso elemental pero se consumen en otro.

---

La velocidad de una reacción viene determinada por la reacción elemental más lenta, llamada **etapa limitante** o **controlante** de la **velocidad**.

{{% /section %}}

---

{{% section %}}

## Velocidad de reacción

Es la **velocidad** a la que **ocurre** una **reacción química**. En una **ecuación química** general:

$$
a\mathrm A + b\mathrm B \longrightarrow c\mathrm C + d\mathrm D,
$$

(continúa hacia abajo)

👇

---

$a$, $b$, $c$ y $d$ representan los **coeficientes estequiométricos** mientras que A, B, C y D representan los **símbolos químicos** de los átomos o la **fórmula molecular** de los compuestos que reaccionan (lado izquierdo) y los que se producen (lado derecho).

---

Definimos la **velocidad instantánea de reacción**, $v$, como:

$$
v = - \frac{1}{a} \frac{\mathrm d [\mathrm A]}{\mathrm d t} = - \frac{1}{b} \frac{\mathrm d [\mathrm B]}{\mathrm d t} = \frac{1}{c} \frac{\mathrm d [\mathrm C]}{\mathrm d t} = \frac{1}{d} \frac{\mathrm d [\mathrm D]}{\mathrm d t},
$$

donde [ ] representa **concentración**, medida en mol/L.

---

La **velocidad media de reacción** se define como la variación de la concentración de una especie, $\Delta [A]$, en un intervalo de tiempo, $\Delta t$, dado:

$$
v_\mathrm m = - \frac{1}{a} \frac{\Delta [\mathrm A]}{\Delta t} = - \frac{1}{b} \frac{\Delta [\mathrm B]}{\Delta t} = \frac{1}{c} \frac{\Delta [\mathrm C]}{\Delta t} = \frac{1}{d} \frac{\Delta [\mathrm D]}{\Delta t}
$$

---

Si se trabaja con gases a temperatura constante, podemos utilizar presiones parciales en lugar de concentraciones:

$$
\begin{align*}
pV &= nRT \\
\frac{p}{RT} &= \frac{n}{V} \Rightarrow p = [\ ]RT
\end{align*}
$$

---

En general, la velocidad de una reacción química disminuye con el tiempo y se determina experimentalmente, midiendo la concentración a intervalos de tiempo conocidos.

---

Notar que la velocidad referida a los reactivos (A y B) presenta un signo menos (–), para transformar la variación (negativa) de la concentración de éstos en una velocidad positiva.

{{% /section %}}

---

{{% section %}}

## Ecuaciones cinéticas

**Relacionan** la **velocidad** de **reacción** con la **concentración** de los **reactivos**:

$$
v = k[\mathrm A]^n[\mathrm B]^m,
$$

(continúa hacia abajo)

👇

---

donde $k$ es la constante de velocidad (${\uparrow}k\rightarrow {\uparrow} v$, notar que [$k$ aumenta exponencialmente con la temperatura](#temperatura)); [A] y [B] las concentraciones (molares) de los reactivos; y $n$ y $m$ son los órdenes de reacción parciales, determinados experimentalmente ($\text{orden total} = n+m$).

---

En el caso de **reacciones elementales** (una sola etapa), los órdenes parciales coinciden con los coeficientes estequiométricos, por lo que el orden total coincide con la **molecularidad**.

---

{{< figure library="true" src="cinetica-quimica-2bach-quimica/orden-reaccion.svg" lightbox="false" width="100%" >}}

---

### Vida media o periodo de semireacción

Definimos la **vida media** o **periodo de semireacción**, $t_{1/2}$, como el tiempo necesario para que la concentración de un determinado reactivo se reduzca a la mitad.

| Orden | Integración | $t_{1/2}$ |
| :---: | :---: | :---: |
| 0 | $[\mathrm A] = [\mathrm A]_0 - kt$ | $\displaystyle \frac{[\mathrm A]_0}{2k}$ |
| 1 | $[\mathrm A] = [\mathrm A]_0 \cdot \mathrm e^{-kt}$ | $\displaystyle \frac{\ln 2}{k}$ |
| 2 | $\displaystyle [\mathrm A] = \frac{[\mathrm A]_0}{1+[\mathrm A]_0 kt}$ | $\displaystyle \frac{1}{k[A]_0}$ |
| 3 | $\displaystyle [\mathrm A] = \frac{[\mathrm A]_0}{\sqrt{1+2[\mathrm A]_0^2 kt}}$ | $\displaystyle \frac{3}{2k[A]_0^2}$ |
{.kinetics-table}

{{% /section %}}

---

{{% section %}}

## Factores que influyen en la velocidad de reacción

- [Naturaleza de los reactivos](#/6/1)
- [Estado de agregación y grado de división de los reactivos](#/6/3)
- [Concentración de los reactivos](#/6/5)
- [Temperatura](#/6/6)
- [Catalizadores](#/6/8)

(continúa hacia abajo)

👇

---

### Naturaleza de los reactivos

La **naturaleza** y la **fuerza** de los **enlaces** en las moléculas **reactivas** influyen en gran medida en la velocidad de su transformación en productos.

---

Las sustancias iónicas suelen reaccionar más rápidamente que las covalentes a temperatura ambiente.

---

### Estado de agregación y grado de división de los reactivos

Cuando los reactivos están en estados distintos, la reacción sólo puede ocurrir en su área de contacto.

---

Esto significa que **cuanto más finamente dividido** esté un **reactivo** sólido o líquido, **mayor** será su **área** de **superficie** por unidad de volumen y **mayor** será el **contacto** con el otro reactivo, por lo que la **reacción** será **más rápida**.

$$
v_\text{gas} > 	v_\text{líquido} > v_\text{sólido}
$$

---

### Concentración de los reactivos

La velocidad de reacción depende de las concentraciones de los reactivos:

$$
v = k[\mathrm A]^n[\mathrm B]^m
$$

**Cuanto mayor** sea la **concentración**, más moléculas habrá y más probable será que colisionen y reaccionen entre sí, dando lugar a un **aumento** de la **velocidad** de **reacción**.

---

### Temperatura

A **mayor temperatura**, las moléculas tienen más energía térmica y son más susceptibles de chocar eficazmente, **aumentando** la **velocidad** de **reacción**.

---

La [**ecuación de Arrhenius**](https://es.wikipedia.org/wiki/Ecuación_de_Arrhenius) relaciona la constante de velocidad $k$ con la temperatura $T$ (dependencia exponencial):

$$
k = A\mathrm e^{-E_\mathrm a/(RT)},
$$

donde $A$ es el factor de frecuencia, que refleja la frecuencia de las colisiones, $E_\mathrm a$ es la energía de activación y $R = 8.314\thinspace \mathrm J\thinspace\mathrm{mol}^{-1}\thinspace\mathrm K^{-1}$ es la constante universal de los gases ideales.

---

### Catalizadores

Un **catalizador** es una **sustancia** que **altera** la **velocidad** de una **reacción** química sin consumirse durante la misma.

---

Distinguimos entre **catalizadores**:

#### Positivos

**Aumentan** la **velocidad** de reacción disminuyendo la energía de activación.

#### Negativos (inhibidores)

**Disminuyen** la **velocidad** de reacción aumentando $E_\mathrm a$.

---

Distinguimos también  entre **catálisis homogénea** o **heterogénea** dependiendo de si la fase del catalizador es la misma o no que la de los reactivos.

---

#### Catálisis enzimática

Las **proteínas** que actúan como **catalizadores** en las **reacciones bioquímicas** se llaman **enzimas**.

{{< figure library="true" src="cinetica-quimica-2bach-quimica/catalisis-enzimatica.svg" title="Modelo de llave y cerradura." lightbox="false" width="100%" >}}

{{% /section %}}

<section id="PDF" data-visibility="uncounted">

## Exportar a PDF

📥 Pincha [**aquí**](?view=print#) y sigue estas **instrucciones**:

1. Abre el diálogo de **Impresión** (Control-P si estás en Windows).
2. Cambia el **Destino** a **Guardar como PDF**.
3. Cambia el **Diseño** a **Horizontal**.
4. Cambia los **Márgenes** a **Ninguno**.
5. Activa la opción **Gráficos de fondo**.

El proceso, en principio, solo funciona con **Google Chrome**.

</section>
