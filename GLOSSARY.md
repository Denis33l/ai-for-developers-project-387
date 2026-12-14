# Call Booking

Сервис, в котором **Administrator** создаёт **Meeting Type**, а **Guest** без регистрации занимает свободный **Slot** и создаёт **Booking**.

## Участники

**Administrator**:
Человек, который создаёт **Meeting Type** и видит предстоящие **Booking** всех типов. В интерфейсе — «Администратор».
_Avoid_: Owner, admin, владелец, календарь владельца

**Guest**:
Человек без регистрации, который выбирает **Meeting Type** и **Slot**, создавая **Booking**.
_Avoid_: Client, Visitor, User, клиент, посетитель

## Бронирование

**Meeting Type**:
Шаблон встречи с названием, необязательным описанием и длительностью; задаёт, сколько длится **Slot**.
_Avoid_: Event Type, Appointment Type, тип события, услуга

**Slot**:
Промежуток времени, который **Guest** может занять, создав **Booking**.
_Avoid_: Time Slot, интервал, таймслот

**Booking**:
Запись **Guest** на **Meeting Type** в конкретный **Slot**.
_Avoid_: Appointment, Reservation, бронь, резервация

**Booking Window**:
Скользящий период из 14 календарных дат — с сегодняшнего дня по сегодня+13 — в часовом поясе администратора, внутри которого доступны **Slot**.
_Avoid_: Horizon, окно бронирования, период записи

## Страницы

**Home Page**:
Публичная страница с описанием сервиса, ведущая на **Booking Page** и **Admin Page**.
_Avoid_: Landing Page, лендинг, маркетинговая страница

**Booking Page**:
Страница, на которой **Guest** выбирает **Meeting Type** и **Slot**.
_Avoid_: Order Page, Checkout

**Admin Page**:
Страница **Administrator** для управления **Meeting Type** и просмотра предстоящих **Booking**. В интерфейсе — «Админка».
_Avoid_: Dashboard, admin panel, панель управления
