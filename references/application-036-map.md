# Матрица заполнения официальной анкеты 036

Бланк: `public/forms/japan-visa-application.pdf`, две страницы A4. Источник и SHA-256 — [requirements-036.md](requirements-036.md). Разметка координат (страница с нуля, x, baseline y, доступная ширина в PDF points) — `applicationPositions` в `src/application-pdf.ts`; координаты checkbox в том же адаптере. Расшифровка граф сверена с инструкцией посольства, доступной из tourism2022.html.

| Графа | Данные приложения | Проверка / отсутствие |
|---|---|---|
| Surname / Given and middle names | draft.surname / givenNames | Только подтверждённая латинская строка из ввода/OCR; пустое = пропуск |
| Other names | otherNames | Латиница, только пользовательское NONE при отсутствии; не угадывается |
| Date / Place of birth | draft.birthDate / birthPlace | Календарная дата, 18+; место вводится город/регион/страна |
| Sex / Marital status | sex / maritalStatus | Явный выбор; отсутствующий выбор не ставит крестик |
| Nationality | RUSSIAN FEDERATION | Из заданной аудитории: паспорт РФ; это не OCR-вывод |
| Former / other nationality | formerNationality | Только ввод пользователя, NONE не подставляется автоматически |
| Government ID | governmentId | Необязателен; инструкция говорит, что в РФ ID не присваиваются |
| Passport type | passportType | Явный выбор; Ordinary не установлен по умолчанию |
| Passport No. / Expiry | draft.passportNumber / passportExpiry | Подтверждённые значения; номер без пробелов, корректная дата, не истёкший паспорт |
| Place / Date of issue / Issuing authority | passportIssuePlace / passportIssueDate / passportAuthority | Английский ввод; дата календарно корректна, не в будущем и не позже expiry |
| Certificate of Eligibility | — | Пусто, не применим к этому туристическому сценарию |
| Purpose | TOURISM | Из фиксированной цели, не генерация LLM |
| Intended length of stay / Arrival | draft.startDate / endDate | Только подтверждённые точные даты; длительность считается включительно, примерный период не переводится в точный |
| Port of entry / ship or airline | arrivalPort / airline | Только известный английский ввод, без вымышленного рейса |
| Hotel Name / Tel / Address | draft.accommodation / hotelPhone / hotelAddress | Первый отель, как поясняет инструкция; сведения не равны бронированию |
| Previous stays | previousStays | Явный ввод дат/сроков или NONE |
| Residential Address / Tel / Mobile / Email | homeAddress / phone / mobile / email | Английский ввод; email проверяется, mobile необязателен |
| Current profession | draft.occupation + occupationDetails | Явная занятость, STUDENT при выборе «Студент»; для OTHER требуется уточнение |
| Employer Name / Tel / Address | organizationName / organizationPhone / organizationAddress | В том числе учебное заведение, как указано в инструкции; данные не выдумываются |
| Partner occupation (Note) | partnerOccupation | Необязателен; сведений о родителях нет, так как сценарий только 18+ |
| Guarantor / Inviter | guarantorMode / inviterMode + соответствующие Name/Phone/Address/BirthDate/Sex/Relationship/Occupation/Nationality | NONE выбирается явно и записывает NO в имени. DETAILS открывает соответствующие поля; скрытые прежние сведения не переносятся. Дата/пол физлица, сведения организации требуют ручной сверки применимости |
| Remarks (Note) | remarks | Необязательный английский текст |
| Six "Have you ever" questions | legal0…legal5 | Только явные Yes/No из контролов; начальные значения пустые, нет модели/автоматического No |
| Details for Yes | legalDetails | При Yes нужно явное пояснение; до 4 строк в отведённой области, переполнение — ошибка, не обрезка |
| Date of application | applicationDate | Явная корректная дата пользователя, не текущий день по умолчанию |
| Signature / Photo / Official use | — | Никогда не заполняются приложением; собственноручная подпись и фото после печати, служебная область неприкосновенна |

Общие правила: дополнительные поля подтверждаются по «Далее»; пустые значения не дополняются догадками. Только английская ASCII-латиница в текущем адаптере, автоматического перевода нет. Шрифт 9 pt, допустимое уменьшение до 7 pt; более длинное значение вызывает понятную ошибку. Координаты проверены на синтетических рендерах, но не физической печатью или реальным приёмом.

Для неполного результата список пропусков показывается рядом, а на каждой странице ставится DRAFT / INCOMPLETE. При исправлении исходных данных старый результат недоступен; предпросмотр использует копию тех же PDF-байтов, которые скачиваются. Шаблон, поля и PDF обрабатываются локально.
