package com.nortia.app.data

data class SupportConversation(
    val id: String,
    val number: Long,
    val subject: String,
    val status: String,
    /** Quién escribió; solo llega en la bandeja del equipo. */
    val person: String?,
    val lastBody: String?,
    val lastFromTeam: Boolean,
    val lastAt: String,
    val unread: Boolean,
    val attachmentPath: String?,
    val attachmentName: String?,
) {
    val label: String get() = "#" + number.toString().padStart(6, '0')
    val closed: Boolean get() = status == "closed"
}

data class SupportMessage(
    val id: String,
    val fromTeam: Boolean,
    val body: String,
    val createdAt: String,
)

data class SupportLink(val ticketId: String, val team: Boolean)

/** Los mismos límites que aplica la base. */
fun supportMessageLimit(team: Boolean): Int = if (team) 4000 else 2000

private val supportLinkPattern =
    Regex("^/support/(inbox|tickets)\\?ticket=([0-9a-fA-F-]{36})$")

/** Conversación a la que apunta un aviso, o null si el enlace no es de soporte. */
fun parseSupportLink(link: String?): SupportLink? {
    val match = supportLinkPattern.find(link.orEmpty()) ?: return null
    return SupportLink(ticketId = match.groupValues[2], team = match.groupValues[1] == "inbox")
}
