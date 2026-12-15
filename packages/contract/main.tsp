import "@typespec/http";
import "@typespec/openapi3";

using Http;

@service(#{ title: "Call Booking API" })
@doc("Упрощённый сервис записи на звонок.")
namespace CallBooking;

@route("/api")
namespace Api {
  @doc("Возвращает ok, когда API запущен и отвечает.")
  @get
  @route("/health")
  op health(): HealthResponse;

  @doc("Публичный список типов встреч в порядке создания; постранично.")
  @get
  @route("/meeting-types")
  op listMeetingTypes(
    @doc("Сколько типов вернуть: от 1 до 50, по умолчанию 10.")
    @query
    @minValue(1)
    @maxValue(50)
    limit?: int32 = 10,

    @doc("Сколько типов пропустить: от 0.")
    @query
    @minValue(0)
    offset?: int32 = 0,
  ): MeetingTypeList | BadRequestResponse;

  @doc("Создаёт тип встречи.")
  @post
  @route("/meeting-types")
  op createMeetingType(@body body: CreateMeetingTypeRequest): {
    @statusCode statusCode: 201;
    @body body: MeetingType;
  } | BadRequestResponse;

  @doc("Возвращает на всё 14-дневное окно свободные слоты и занятые интервалы каждого дня.")
  @get
  @route("/meeting-types/{meetingTypeId}/slots")
  op listSlots(@path @format("uuid") meetingTypeId: string): DaySlots[] | NotFoundResponse;

  @doc("Создаёт Booking: Guest занимает свободный Slot.")
  @post
  @route("/bookings")
  op createBooking(@body body: CreateBookingRequest): {
    @statusCode statusCode: 201;
    @body body: Booking;
  } | BadRequestResponse | NotFoundResponse | SlotUnavailableResponse;

  @doc("Возвращает идущие и предстоящие Booking всех типов встреч по возрастанию начала.")
  @get
  @route("/bookings")
  op listBookings(): Booking[];
}

@doc("Тип встречи: шаблон, который задаёт содержание и длительность встречи.")
model MeetingType {
  @doc("Идентификатор типа встречи (UUID v4).")
  @format("uuid")
  id: string;

  @doc("Название типа встречи.")
  @minLength(1)
  @maxLength(100)
  title: string;

  @doc("Описание типа встречи.")
  @maxLength(500)
  description?: string;

  @doc("Длительность встречи в минутах: от 15 до 240, кратна 15.")
  durationMinutes: MeetingDuration;
}

@doc("Данные для создания типа встречи.")
model CreateMeetingTypeRequest {
  @doc("Название типа встречи: 1–100 символов после удаления пробелов по краям.")
  @minLength(1)
  @maxLength(100)
  title: string;

  @doc("Описание типа встречи: до 500 символов; если не задано, в ответе отсутствует.")
  @maxLength(500)
  description?: string;

  @doc("Длительность встречи в минутах: от 15 до 240, кратна 15.")
  durationMinutes: MeetingDuration;
}

@doc("Страница публичного списка типов встреч.")
model MeetingTypeList {
  @doc("Типы встреч в порядке создания.")
  items: MeetingType[];

  @doc("Общее число типов встреч.")
  @minValue(0)
  total: int32;
}

@doc("День календаря записи: дата в Europe/Moscow, свободные слоты и занятые интервалы дня.")
model DaySlots {
  @doc("Дата в часовом поясе Europe/Moscow.")
  date: plainDate;

  @doc("Свободные слоты дня по возрастанию; может быть пустым.")
  slots: Slot[];

  @doc(
    "Занятые интервалы дня по возрастанию dateStart; может быть пустым. Содержат только время: без данных Guest и без признака типа встречи."
  )
  busy: BusyInterval[];
}

@doc("Свободный слот: полуинтервал [dateStart, dateEnd).")
model Slot {
  @doc("Начало слота, UTC.")
  dateStart: utcDateTime;

  @doc("Конец слота, UTC; равен dateStart + durationMinutes.")
  dateEnd: utcDateTime;
}

@doc("Занятый интервал дня: полуинтервал [dateStart, dateEnd) одной Booking без данных Guest.")
model BusyInterval {
  @doc("Начало занятого интервала, UTC.")
  dateStart: utcDateTime;

  @doc("Конец занятого интервала, UTC.")
  dateEnd: utcDateTime;
}

@doc("Запрос на создание Booking.")
model CreateBookingRequest {
  @doc("Идентификатор типа встречи.")
  @format("uuid")
  meetingTypeId: string;

  @doc("Начало слота, UTC; обязано совпасть со стартом свободного слота.")
  dateStart: utcDateTime;

  @doc("Данные Guest.")
  guest: GuestData;
}

@doc("Данные Guest: имя, email и необязательный комментарий.")
model GuestData {
  @doc("Имя: 1–100 символов после удаления пробелов по краям.")
  @minLength(1)
  @maxLength(100)
  name: string;

  @doc("Email: валидный адрес до 254 символов; регистр сохраняется.")
  @maxLength(254)
  @format("email")
  email: string;

  @doc("Комментарий: до 500 символов; если пуст, в ответе отсутствует.")
  @maxLength(500)
  comment?: string;
}

@doc("Booking: запись Guest на Meeting Type в конкретный Slot.")
model Booking {
  @doc("Идентификатор брони (UUID v4).")
  @format("uuid")
  id: string;

  @doc("Тип встречи, на который записан Guest.")
  meetingType: MeetingTypeRef;

  @doc("Начало слота, UTC.")
  dateStart: utcDateTime;

  @doc("Конец слота, UTC; равен dateStart + durationMinutes.")
  dateEnd: utcDateTime;

  @doc("Данные Guest.")
  guest: GuestData;

  @doc("Момент создания брони, UTC.")
  createdAt: utcDateTime;
}

@doc("Краткие сведения о типе встречи внутри Booking.")
model MeetingTypeRef {
  @doc("Идентификатор типа встречи.")
  @format("uuid")
  id: string;

  @doc("Название типа встречи.")
  title: string;
}

@doc("Тело любой ошибки API.")
model ErrorResponse {
  @doc("Описание ошибки.")
  error: ErrorBody;
}

@doc("Описание ошибки: код, сообщение и необязательные детали валидации.")
model ErrorBody {
  @doc("Стабильный машинный код ошибки.")
  code: ErrorCode;

  @doc("Русское сообщение для показа пользователю.")
  message: string;

  @doc("Ошибки полей; только для кода validation_error.")
  details?: ValidationIssue[];
}

@doc("Код ошибки API.")
union ErrorCode {
  validation_error: "validation_error",
  not_found: "not_found",
  slot_not_available: "slot_not_available",
}

@doc("Ошибка одного поля запроса.")
model ValidationIssue {
  @doc("Путь к полю, например guest.email.")
  field: string;

  @doc("Сообщение об ошибке поля.")
  message: string;
}

@doc("Ошибка валидации запроса (400).")
model BadRequestResponse {
  @statusCode statusCode: 400;
  @body body: ErrorResponse;
}

@doc("Ресурс не найден (404).")
model NotFoundResponse {
  @statusCode statusCode: 404;
  @body body: ErrorResponse;
}

@doc("Слот недоступен (409).")
model SlotUnavailableResponse {
  @statusCode statusCode: 409;
  @body body: ErrorResponse;
}

@doc("Допустимая длительность встречи в минутах: 15–240 с шагом 15.")
union MeetingDuration {
  d15: 15,
  d30: 30,
  d45: 45,
  d60: 60,
  d75: 75,
  d90: 90,
  d105: 105,
  d120: 120,
  d135: 135,
  d150: 150,
  d165: 165,
  d180: 180,
  d195: 195,
  d210: 210,
  d225: 225,
  d240: 240,
}

model HealthResponse {
  status: "ok";
}
