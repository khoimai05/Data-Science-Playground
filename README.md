# Data Science Playground

Interactive, browser-based visualizations of core machine learning algorithms

**[Live demos](https://khoimai05.github.io/Data-Science-Playground/)** · click to drop points, tweak parameters, and watch the math happen in real time.

---

## Demos

In every demo: click to add a point, drag to move it, and right-click it (or drag it off the plot) to remove it. With a keyboard, focus the plot and use the arrow keys, Enter and Delete.

### Linear Regression
Fit `y = mx + b` by minimizing mean squared error. Watch gradient descent move the line, with residuals drawn live, while a map of the loss surface shows the path it takes. Click the map to choose a starting line, or raise the learning rate until it diverges.

### Logistic Regression
Binary classification with a sigmoid and cross-entropy loss, trained by gradient descent. Shading shows the predicted probability, misclassified points are circled, and the loss is plotted at each step. Compare separable data with overlapping data.

### K-Nearest Neighbors
No training step. Decision regions repaint as you edit points, change K, or switch between Euclidean and Manhattan distance. Hover to see which neighbors vote, and compare leave-one-out error with training error to choose K.

### Decision Tree
Grow a tree one level at a time and watch it cut the plot into boxes. Hover to read the questions behind any region. Test points are held out, so the error chart shows where extra depth stops helping and starts memorizing.

### Neural Network
Train a network with one hidden layer, written from scratch with backpropagation. Dashed lines show what each neuron contributes to the curved boundary, and training and test loss are plotted together so you can see overfitting begin.

### K-Means Clustering
Watch the two halves of each round: assign points, then move centroids. Compare **k-means++** with random starts, and follow the within-cluster sum of squares (WCSS) as it drops. Try the ring dataset to see where k-means struggles.

### Principal Component Analysis
See the eigenvectors (the axes of maximum variance) drawn live on your points, then rotate the data into PC space. Pick your own axis and see how much variance it keeps compared with PC1.

---

## How to Run

No install, build step or server. Clone the repo and open `index.html` in a browser:

```bash
git clone https://github.com/khoimai05/Data-Science-Playground.git
cd Data-Science-Playground
open index.html   # macOS; on Windows: start index.html
```

The algorithms have unit tests, which need Node 20 or newer and no packages:

```bash
node --test
```

---

## Project Structure

```
Data-Science-Playground/
├── index.html              # landing page
├── assets/
│   ├── playground.css      # all styles
│   ├── playground.js       # shared plot, line chart, point editing, controls
│   └── previews.js         # landing page thumbnails
├── linear-regression/      # each demo folder has the same three files:
│   ├── index.html          #   page and explanation
│   ├── model.js            #   the algorithm, with no drawing code
│   └── app.js              #   drawing and controls
├── logistic-regression/
├── knn/
├── decision-tree/
├── neural-network/
├── kmeans/
├── pca/
└── tests/
    └── models.test.js
```

---

## Design

- **Dark, minimal UI** - Sora + JetBrains Mono, `#0a0a0a` background
- **Canvas-based rendering** - all visuals drawn with the 2D Canvas API, no SVG or charting libraries
- **Equal x and y scales** - distances and right angles on screen match the math
- **Region fills** - decision regions computed by classifying a low-res pixel grid and scaling it up
- **Color is never the only cue** - classes also differ by shape, and clusters are numbered

---

## Concepts Covered

| Demo | Key ideas |
|---|---|
| Linear Regression | MSE loss, gradient descent, learning rate, loss surface, residuals |
| Logistic Regression | Sigmoid, cross-entropy, decision boundary |
| KNN | Non-parametric classification, distance metrics, decision regions, leave-one-out error |
| Decision Tree | Gini impurity, greedy splits, train/test split, overfitting |
| Neural Network | Hidden layers, backpropagation, momentum, train/test split, overfitting |
| K-Means | Unsupervised clustering, k-means++, WCSS, convergence |
| PCA | Eigenvectors, variance, dimensionality reduction |

---

*Built by Khoi - interactive ML demos for learning and intuition.*
