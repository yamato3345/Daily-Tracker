FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY DailyTracker.csproj ./
RUN dotnet restore DailyTracker.csproj
COPY . ./
RUN dotnet publish DailyTracker.csproj --configuration Release --no-restore --output /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app/publish/ ./
ENV ASPNETCORE_HTTP_PORTS=10000
EXPOSE 10000
USER $APP_UID
CMD ["/bin/sh", "-c", "dotnet DailyTracker.dll --init-db && exec dotnet DailyTracker.dll"]
