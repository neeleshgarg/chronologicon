const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates a single pipe-delimited line and returns a parsed event or an error.
 * Expected format: eventId|eventName|startDate|endDate|parentId|researchValue|description
 */
function validateLine(line, lineNumber) {
  const fields = line.split('|');

  if (fields.length !== 7) {
    return {
      valid: false,
      error: `Line ${lineNumber}: Invalid field count — expected 7 fields, got ${fields.length}`,
    };
  }

  const [eventId, eventName, startDateStr, endDateStr, parentIdStr, researchValueStr, description] = fields.map((f) => f.trim());

  // Validate event_id is UUID
  if (!UUID_REGEX.test(eventId)) {
    return {
      valid: false,
      error: `Line ${lineNumber}: Invalid UUID for event_id: '${eventId}'`,
    };
  }

  // Validate event_name is non-empty
  if (!eventName) {
    return {
      valid: false,
      error: `Line ${lineNumber}: event_name is empty`,
    };
  }

  // Validate dates are ISO 8601
  const startDate = new Date(startDateStr);
  const endDate = new Date(endDateStr);

  if (isNaN(startDate.getTime())) {
    return {
      valid: false,
      error: `Line ${lineNumber}: Invalid date format for start_date: '${startDateStr}'`,
    };
  }

  if (isNaN(endDate.getTime())) {
    return {
      valid: false,
      error: `Line ${lineNumber}: Invalid date format for end_date: '${endDateStr}'`,
    };
  }

  if (endDate <= startDate) {
    return {
      valid: false,
      error: `Line ${lineNumber}: end_date must be after start_date`,
    };
  }

  // Validate parent_event_id (NULL or valid UUID)
  const parentEventId = parentIdStr === 'NULL' || parentIdStr === '' ? null : parentIdStr;
  if (parentEventId && !UUID_REGEX.test(parentEventId)) {
    return {
      valid: false,
      error: `Line ${lineNumber}: Invalid UUID for parent_event_id: '${parentIdStr}'`,
    };
  }

  // Validate research value is a non-negative integer
  const researchValue = parseInt(researchValueStr, 10);
  if (isNaN(researchValue) || researchValue < 0) {
    return {
      valid: false,
      error: `Line ${lineNumber}: Invalid research value — must be a non-negative integer: '${researchValueStr}'`,
    };
  }

  // Calculate duration in minutes
  const durationMinutes = Math.round((endDate - startDate) / 60000);

  return {
    valid: true,
    event: {
      event_id: eventId,
      event_name: eventName,
      description: description || null,
      start_date: startDate.toISOString(),
      end_date: endDate.toISOString(),
      duration_minutes: durationMinutes,
      parent_event_id: parentEventId,
      metadata: {
        research_value: researchValue,
        source_line: lineNumber,
      },
    },
  };
}

function isUUID(str) {
  return UUID_REGEX.test(str);
}

module.exports = { validateLine, isUUID };
