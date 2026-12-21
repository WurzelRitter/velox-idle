FROM nginx:alpine
COPY index.html style.css game.js /usr/share/nginx/html/
COPY core/ /usr/share/nginx/html/core/
COPY data/ /usr/share/nginx/html/data/
EXPOSE 80
