---
title: "Historia de la Ciencia"  # Add a page title.
breadcrumb_title: "📖 Historia de la Ciencia"
summary: "Biografías y principales contribuciones de los grandes científicos y científicas de la historia."  # Add a page description.
# El buscador indexa esta página como destino de las biografías.
keywords:
  - Andrés Manuel del Río
  - Antoine-Laurent Lavoisier
  - Ernest Rutherford
  - Galileo Galilei
  - Isaac Newton
  - James Clerk Maxwell
  - John Dalton
  - Joseph John Thomson
  - Marguerite Perey
  - Marie Curie
  - Marie-Anne P. Paulze-Lavoisier
  - Niels Bohr
type: "widget_page"  # Page type is a Widget Page
url: "/recursos-fisica-quimica/historia-ciencia/"
outputs: [HTML]
# Las biografías enlazan a esta sección y las tarjetas publican sus propias miniaturas.
cascade:
  - build:
      render: link
      publishResources: false
    sitemap:
      disable: true
    target:
      path: "/recursos-fisica-quimica/historia-ciencia/biografias/**"
---
